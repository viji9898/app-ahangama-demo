import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { recordAdminAuditEvent } from './_shared/admin-audit.js'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const roleSchema = z.enum([
  'admin_officer',
  'screening_reviewer',
  'super_admin',
])
const createSchema = z.object({
  email: z.string().trim().email().max(320),
  role: roleSchema,
})

function accessDenied(statusCode: number) {
  return jsonResponse(statusCode, {
    error: {
      code:
        statusCode === 401
          ? 'ADMIN_AUTHENTICATION_REQUIRED'
          : 'SUPER_ADMIN_REQUIRED',
      message:
        statusCode === 401
          ? 'Sign in to continue.'
          : 'Only a Super Admin can manage administrator access.',
    },
  })
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const admin = await getAuthenticatedAdmin(event)
  if (!admin) {
    return accessDenied(401)
  }
  if (admin.role !== 'super_admin') {
    return accessDenied(403)
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const clientAddressHash = hashClientAddress(
    config.authSecret,
    getClientAddress(event),
  )

  if (event.httpMethod === 'GET') {
    const users = await sql`
      SELECT
        id,
        email,
        role,
        status,
        is_protected,
        google_subject IS NOT NULL AS google_linked,
        totp_enrolled_at,
        last_signed_in_at,
        created_at,
        updated_at
      FROM admin_users
      ORDER BY
        CASE WHEN status = 'active' THEN 0 ELSE 1 END,
        email
    `
    await recordAdminAuditEvent(sql, {
      adminUserId: admin.id,
      action: 'admin.users.listed',
      targetType: 'admin_user',
      clientAddressHash,
    })
    return jsonResponse(200, {
      users: users.map((user) => ({
        id: String(user.id),
        email: String(user.email),
        role: String(user.role),
        status: String(user.status),
        isProtected: Boolean(user.is_protected),
        googleLinked: Boolean(user.google_linked),
        totpEnrolledAt: user.totp_enrolled_at
          ? String(user.totp_enrolled_at)
          : null,
        lastSignedInAt: user.last_signed_in_at
          ? String(user.last_signed_in_at)
          : null,
        createdAt: String(user.created_at),
        updatedAt: String(user.updated_at),
        isCurrentUser: String(user.id) === admin.id,
      })),
    })
  }

  let parsedBody: unknown
  try {
    parsedBody = parseJsonBody(event)
  } catch {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_JSON',
        message: 'The request body must contain valid JSON.',
      },
    })
  }
  const input = createSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_ADMIN_USER',
        message: 'Enter a valid email address and administrator role.',
      },
    })
  }

  const email = input.data.email.toLowerCase()
  try {
    const created = await sql`
      WITH created_user AS (
        INSERT INTO admin_users (email, role)
        VALUES (${email}, ${input.data.role})
        RETURNING id, email, role, status, created_at, updated_at
      ),
      audit_event AS (
        INSERT INTO admin_audit_events (
          admin_user_id,
          action,
          target_type,
          target_id,
          client_address_hash,
          metadata
        )
        SELECT
          ${admin.id}::uuid,
          'admin.user.created',
          'admin_user',
          created_user.id::text,
          ${clientAddressHash},
          ${JSON.stringify({ role: input.data.role })}::jsonb
        FROM created_user
      )
      SELECT *
      FROM created_user
    `
    const user = created[0]
    return jsonResponse(201, {
      user: {
        id: String(user.id),
        email: String(user.email),
        role: String(user.role),
        status: String(user.status),
        isProtected: false,
        googleLinked: false,
        totpEnrolledAt: null,
        lastSignedInAt: null,
        createdAt: String(user.created_at),
        updatedAt: String(user.updated_at),
        isCurrentUser: false,
      },
    })
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === '23505'
    ) {
      return jsonResponse(409, {
        error: {
          code: 'ADMIN_USER_EXISTS',
          message: 'An administrator with this email address already exists.',
        },
      })
    }
    throw error
  }
}

import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { getAdminUserId } from './_shared/admin-user-request.js'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const userIdSchema = z.string().uuid()
const roleSchema = z.enum([
  'admin_officer',
  'screening_reviewer',
  'super_admin',
])
const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('set-role'), role: roleSchema }),
  z.object({
    action: z.literal('set-status'),
    status: z.enum(['active', 'disabled']),
  }),
])

function errorResponse(
  statusCode: number,
  code: string,
  message: string,
) {
  return jsonResponse(statusCode, { error: { code, message } })
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'PATCH') {
    return methodNotAllowed()
  }

  const admin = await getAuthenticatedAdmin(event)
  if (!admin) {
    return errorResponse(
      401,
      'ADMIN_AUTHENTICATION_REQUIRED',
      'Sign in to continue.',
    )
  }
  if (admin.role !== 'super_admin') {
    return errorResponse(
      403,
      'SUPER_ADMIN_REQUIRED',
      'Only a Super Admin can manage administrator access.',
    )
  }

  const userId = userIdSchema.safeParse(getAdminUserId(event))
  if (!userId.success) {
    return errorResponse(
      404,
      'ADMIN_USER_NOT_FOUND',
      'The administrator could not be found.',
    )
  }
  if (userId.data === admin.id) {
    return errorResponse(
      409,
      'CURRENT_ADMIN_PROTECTED',
      'You cannot change your own role or remove your own access.',
    )
  }

  let parsedBody: unknown
  try {
    parsedBody = parseJsonBody(event)
  } catch {
    return errorResponse(
      400,
      'INVALID_JSON',
      'The request body must contain valid JSON.',
    )
  }
  const input = inputSchema.safeParse(parsedBody)
  if (!input.success) {
    return errorResponse(
      400,
      'INVALID_ADMIN_USER_CHANGE',
      'Choose a valid role or access status.',
    )
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const targets = await sql`
    SELECT id, role, status, is_protected
    FROM admin_users
    WHERE id = ${userId.data}::uuid
    LIMIT 1
  `
  const target = targets[0]
  if (!target) {
    return errorResponse(
      404,
      'ADMIN_USER_NOT_FOUND',
      'The administrator could not be found.',
    )
  }
  if (target.is_protected) {
    return errorResponse(
      409,
      'PROTECTED_SUPER_ADMIN',
      'The protected root Super Admin role and access cannot be changed.',
    )
  }

  const removesActiveSuperAdmin =
    target.role === 'super_admin' &&
    target.status === 'active' &&
    ((input.data.action === 'set-role' &&
      input.data.role !== 'super_admin') ||
      (input.data.action === 'set-status' &&
        input.data.status === 'disabled'))
  if (removesActiveSuperAdmin) {
    const activeSuperAdmins = await sql`
      SELECT COUNT(*)::int AS count
      FROM admin_users
      WHERE role = 'super_admin'
        AND status = 'active'
    `
    if (Number(activeSuperAdmins[0]?.count || 0) <= 1) {
      return errorResponse(
        409,
        'LAST_SUPER_ADMIN_PROTECTED',
        'At least one active Super Admin must remain.',
      )
    }
  }

  const role =
    input.data.action === 'set-role'
      ? input.data.role
      : String(target.role)
  const status =
    input.data.action === 'set-status'
      ? input.data.status
      : String(target.status)
  const clientAddressHash = hashClientAddress(
    config.authSecret,
    getClientAddress(event),
  )
  const auditAction =
    input.data.action === 'set-role'
      ? 'admin.user.role_changed'
      : status === 'active'
        ? 'admin.user.reactivated'
        : 'admin.user.deactivated'
  const auditMetadata =
    input.data.action === 'set-role'
      ? { previousRole: String(target.role), role }
      : { previousStatus: String(target.status), status }
  const changed = await sql`
    WITH updated_user AS (
      UPDATE admin_users
      SET
        role = ${role},
        status = ${status},
        totp_secret_encrypted = CASE
          WHEN ${role} = 'super_admin'
            THEN totp_secret_encrypted
          ELSE NULL
        END,
        totp_enrolled_at = CASE
          WHEN ${role} = 'super_admin'
            THEN totp_enrolled_at
          ELSE NULL
        END,
        updated_at = NOW()
      WHERE id = ${userId.data}::uuid
        AND role = ${String(target.role)}
        AND status = ${String(target.status)}
        AND is_protected = FALSE
      RETURNING id, email, role, status, google_subject,
        is_protected, totp_enrolled_at, last_signed_in_at,
        created_at, updated_at
    ),
    deleted_sessions AS (
      DELETE FROM admin_sessions
      WHERE admin_user_id IN (SELECT id FROM updated_user)
    ),
    consumed_challenges AS (
      UPDATE admin_login_challenges
      SET consumed_at = NOW()
      WHERE admin_user_id IN (SELECT id FROM updated_user)
        AND consumed_at IS NULL
    ),
    deleted_recovery_codes AS (
      DELETE FROM admin_recovery_codes
      WHERE ${role} <> 'super_admin'
        AND admin_user_id IN (SELECT id FROM updated_user)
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
        ${auditAction},
        'admin_user',
        updated_user.id::text,
        ${clientAddressHash},
        ${JSON.stringify(auditMetadata)}::jsonb
      FROM updated_user
    )
    SELECT *
    FROM updated_user
  `
  const user = changed[0]
  if (!user) {
    return errorResponse(
      409,
      'ADMIN_USER_CHANGE_FAILED',
      'The administrator access change could not be completed.',
    )
  }

  return jsonResponse(200, {
    user: {
      id: String(user.id),
      email: String(user.email),
      role: String(user.role),
      status: String(user.status),
      isProtected: Boolean(user.is_protected),
      googleLinked: Boolean(user.google_subject),
      totpEnrolledAt: user.totp_enrolled_at
        ? String(user.totp_enrolled_at)
        : null,
      lastSignedInAt: user.last_signed_in_at
        ? String(user.last_signed_in_at)
        : null,
      createdAt: String(user.created_at),
      updatedAt: String(user.updated_at),
      isCurrentUser: false,
    },
  })
}

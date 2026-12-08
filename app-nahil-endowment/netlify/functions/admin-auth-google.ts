import type { Handler } from '@netlify/functions'
import { OAuth2Client } from 'google-auth-library'
import { z } from 'zod'
import { recordAdminAuditEvent } from './_shared/admin-audit.js'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import {
  createAdminToken,
  hashAdminToken,
} from './_shared/admin-security.js'
import {
  adminChallengeCookie,
  adminSessionCookie,
} from './_shared/admin-http.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const inputSchema = z.object({
  credential: z.string().min(100).max(10_000),
})

const UNAUTHORIZED_RESPONSE = {
  error: {
    code: 'ADMIN_ACCESS_DENIED',
    message: 'This Google account is not authorized for the administrator portal.',
  },
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return methodNotAllowed()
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

  const input = inputSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, UNAUTHORIZED_RESPONSE)
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const clientAddressHash = hashClientAddress(
    config.authSecret,
    getClientAddress(event),
  )
  const recentAttempts = await sql`
    SELECT COUNT(*)::int AS count
    FROM admin_audit_events
    WHERE client_address_hash = ${clientAddressHash}
      AND action IN (
        'admin.auth.google_verified',
        'admin.auth.google_failed',
        'admin.auth.google_unauthorized'
      )
      AND created_at > NOW() - INTERVAL '15 minutes'
  `
  if (Number(recentAttempts[0]?.count || 0) >= 10) {
    return jsonResponse(429, {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many administrator sign-in attempts. Wait and try again.',
      },
    })
  }

  let payload
  try {
    const client = new OAuth2Client(config.googleClientId)
    const ticket = await client.verifyIdToken({
      idToken: input.data.credential,
      audience: config.googleClientId,
    })
    payload = ticket.getPayload()
  } catch (error) {
    console.error(
      'Google administrator credential verification failed.',
      error instanceof Error ? error.message : 'Unknown verification error',
    )
    await recordAdminAuditEvent(sql, {
      action: 'admin.auth.google_failed',
      clientAddressHash,
    })
    return jsonResponse(401, UNAUTHORIZED_RESPONSE)
  }

  if (!payload?.email || !payload.email_verified || !payload.sub) {
    await recordAdminAuditEvent(sql, {
      action: 'admin.auth.google_failed',
      clientAddressHash,
      metadata: { reason: 'missing_verified_identity' },
    })
    return jsonResponse(401, UNAUTHORIZED_RESPONSE)
  }

  const email = payload.email.toLowerCase()
  const admins = await sql`
    SELECT id, email, role, google_subject, totp_enrolled_at
    FROM admin_users
    WHERE email = ${email}
      AND status = 'active'
    LIMIT 1
  `
  const admin = admins[0]
  if (
    !admin ||
    (admin.google_subject && String(admin.google_subject) !== payload.sub)
  ) {
    await recordAdminAuditEvent(sql, {
      action: 'admin.auth.google_unauthorized',
      clientAddressHash,
    })
    return jsonResponse(403, UNAUTHORIZED_RESPONSE)
  }

  if (admin.role !== 'super_admin') {
    const sessionToken = createAdminToken()
    const sessionHash = hashAdminToken(config.authSecret, sessionToken)
    const created = await sql`
      WITH linked_admin AS (
        UPDATE admin_users
        SET
          google_subject = COALESCE(google_subject, ${payload.sub}),
          last_signed_in_at = NOW(),
          updated_at = NOW()
        WHERE id = ${String(admin.id)}::uuid
          AND status = 'active'
          AND role <> 'super_admin'
          AND (
            google_subject IS NULL
            OR google_subject = ${payload.sub}
          )
        RETURNING id
      ),
      expired_challenges AS (
        UPDATE admin_login_challenges
        SET consumed_at = NOW()
        WHERE admin_user_id = ${String(admin.id)}::uuid
          AND consumed_at IS NULL
      ),
      created_session AS (
        INSERT INTO admin_sessions (
          admin_user_id,
          token_hash,
          expires_at
        )
        SELECT id, ${sessionHash}, NOW() + INTERVAL '8 hours'
        FROM linked_admin
        RETURNING id, admin_user_id
      ),
      audit_events AS (
        INSERT INTO admin_audit_events (
          admin_user_id,
          action,
          client_address_hash,
          metadata
        )
        SELECT
          created_session.admin_user_id,
          audit.action,
          ${clientAddressHash},
          '{"method":"google"}'::jsonb
        FROM created_session
        CROSS JOIN (
          VALUES
            ('admin.auth.google_verified'),
            ('admin.auth.signed_in')
        ) AS audit(action)
      )
      SELECT id
      FROM created_session
    `
    if (!created[0]) {
      return jsonResponse(409, {
        error: {
          code: 'IDENTITY_LINK_FAILED',
          message:
            'This Google identity could not be linked. Contact a Super Admin.',
        },
      })
    }

    return jsonResponse(
      200,
      {
        authenticated: true,
        user: {
          email: String(admin.email),
          role: String(admin.role),
        },
      },
      { 'Set-Cookie': adminSessionCookie(sessionToken) },
    )
  }

  const challengeToken = createAdminToken()
  const challengeHash = hashAdminToken(
    config.authSecret,
    challengeToken,
  )
  const created = await sql`
    WITH linked_admin AS (
      UPDATE admin_users
      SET
        google_subject = COALESCE(google_subject, ${payload.sub}),
        updated_at = NOW()
      WHERE id = ${String(admin.id)}::uuid
        AND status = 'active'
        AND role = 'super_admin'
        AND (
          google_subject IS NULL
          OR google_subject = ${payload.sub}
        )
      RETURNING id
    ),
    expired_challenges AS (
      UPDATE admin_login_challenges
      SET consumed_at = NOW()
      WHERE admin_user_id = ${String(admin.id)}::uuid
        AND consumed_at IS NULL
    )
    INSERT INTO admin_login_challenges (
      admin_user_id,
      token_hash,
      expires_at
    )
    SELECT id, ${challengeHash}, NOW() + INTERVAL '10 minutes'
    FROM linked_admin
    RETURNING id
  `
  if (!created[0]) {
    return jsonResponse(409, {
      error: {
        code: 'IDENTITY_LINK_FAILED',
        message: 'This Google identity could not be linked. Contact a Super Admin.',
      },
    })
  }

  await recordAdminAuditEvent(sql, {
    adminUserId: String(admin.id),
    action: 'admin.auth.google_verified',
    clientAddressHash,
  })

  return jsonResponse(
    200,
    {
      requiresTotpEnrollment: !admin.totp_enrolled_at,
      user: {
        email: String(admin.email),
        role: String(admin.role),
      },
    },
    { 'Set-Cookie': adminChallengeCookie(challengeToken) },
  )
}

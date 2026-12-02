import type { HandlerEvent } from '@netlify/functions'
import { getAdminAuthConfig } from './config.js'
import { hashAdminToken } from './admin-security.js'
import { createDatabase } from './database.js'
import { getAdminSessionToken } from './admin-http.js'

export type AdminRole =
  | 'admin_officer'
  | 'screening_reviewer'
  | 'super_admin'

export interface AuthenticatedAdmin {
  id: string
  email: string
  role: AdminRole
  sessionId: string
}

export async function getAuthenticatedAdmin(
  event: HandlerEvent,
): Promise<AuthenticatedAdmin | null> {
  const token = getAdminSessionToken(event)
  if (!token) {
    return null
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const tokenHash = hashAdminToken(config.authSecret, token)
  const rows = await sql`
    SELECT
      session.id AS session_id,
      admin.id,
      admin.email,
      admin.role
    FROM admin_sessions AS session
    JOIN admin_users AS admin ON admin.id = session.admin_user_id
    WHERE session.token_hash = ${tokenHash}
      AND session.expires_at > NOW()
      AND session.last_seen_at > NOW() - INTERVAL '15 minutes'
      AND admin.status = 'active'
    LIMIT 1
  `
  const admin = rows[0]
  if (!admin) {
    return null
  }

  await sql`
    UPDATE admin_sessions
    SET last_seen_at = NOW()
    WHERE id = ${String(admin.session_id)}::uuid
  `

  return {
    id: String(admin.id),
    email: String(admin.email),
    role: String(admin.role) as AdminRole,
    sessionId: String(admin.session_id),
  }
}

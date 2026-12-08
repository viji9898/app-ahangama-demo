import type { HandlerEvent } from '@netlify/functions'
import { getSessionConfig } from './config.js'
import { hashSessionToken } from './crypto.js'
import { createDatabase } from './database.js'
import { getCookie } from './http.js'

export interface AuthenticatedApplicant {
  id: string
  email: string
}

export async function getAuthenticatedApplicant(
  event: HandlerEvent,
): Promise<AuthenticatedApplicant | null> {
  const token = getCookie(event, 'nwef_session')
  if (!token) {
    return null
  }

  const config = getSessionConfig()
  const sql = createDatabase(config.databaseUrl)
  const tokenHash = hashSessionToken(config.authSecret, token)
  const rows = await sql`
    SELECT u.id, u.email
    FROM applicant_sessions AS s
    JOIN applicant_users AS u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > NOW()
    LIMIT 1
  `

  if (!rows[0]) {
    return null
  }

  return {
    id: String(rows[0].id),
    email: String(rows[0].email),
  }
}

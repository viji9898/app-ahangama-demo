import type { Handler } from '@netlify/functions'
import { getSessionConfig } from './_shared/config.js'
import { hashSessionToken } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  expiredSessionCookie,
  getCookie,
  jsonResponse,
  methodNotAllowed,
} from './_shared/http.js'

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return methodNotAllowed()
  }

  const token = getCookie(event, 'nwef_session')
  if (!token) {
    return jsonResponse(200, { authenticated: false })
  }

  const config = getSessionConfig()
  const sql = createDatabase(config.databaseUrl)
  const tokenHash = hashSessionToken(config.authSecret, token)
  const rows = await sql`
    SELECT u.email
    FROM applicant_sessions AS s
    JOIN applicant_users AS u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > NOW()
    LIMIT 1
  `

  const session = rows[0]
  if (!session) {
    return jsonResponse(
      200,
      { authenticated: false },
      { 'Set-Cookie': expiredSessionCookie() },
    )
  }

  await sql`
    UPDATE applicant_sessions
    SET last_seen_at = NOW()
    WHERE token_hash = ${tokenHash}
  `

  return jsonResponse(200, {
    authenticated: true,
    user: { email: String(session.email) },
  })
}

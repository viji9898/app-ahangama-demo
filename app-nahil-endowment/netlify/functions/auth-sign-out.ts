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
  if (event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const token = getCookie(event, 'nwef_session')
  if (token) {
    const config = getSessionConfig()
    const sql = createDatabase(config.databaseUrl)
    const tokenHash = hashSessionToken(config.authSecret, token)
    await sql`
      DELETE FROM applicant_sessions
      WHERE token_hash = ${tokenHash}
    `
  }

  return jsonResponse(
    200,
    { message: 'You have been signed out.' },
    { 'Set-Cookie': expiredSessionCookie() },
  )
}

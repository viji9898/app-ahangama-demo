import type { Handler } from '@netlify/functions'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { recordAdminAuditEvent } from './_shared/admin-audit.js'
import { expiredAdminSessionCookie } from './_shared/admin-http.js'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
} from './_shared/http.js'

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const admin = await getAuthenticatedAdmin(event)
  if (admin) {
    const config = getAdminAuthConfig()
    const sql = createDatabase(config.databaseUrl)
    await sql`
      DELETE FROM admin_sessions
      WHERE id = ${admin.sessionId}::uuid
    `
    await recordAdminAuditEvent(sql, {
      adminUserId: admin.id,
      action: 'admin.auth.signed_out',
      clientAddressHash: hashClientAddress(
        config.authSecret,
        getClientAddress(event),
      ),
    })
  }

  return jsonResponse(
    200,
    { message: 'You are signed out.' },
    { 'Set-Cookie': expiredAdminSessionCookie() },
  )
}

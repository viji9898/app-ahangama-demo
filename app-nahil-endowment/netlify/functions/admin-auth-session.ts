import type { Handler } from '@netlify/functions'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { expiredAdminSessionCookie } from './_shared/admin-http.js'
import { jsonResponse, methodNotAllowed } from './_shared/http.js'

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return methodNotAllowed()
  }

  const admin = await getAuthenticatedAdmin(event)
  if (!admin) {
    return jsonResponse(
      200,
      { authenticated: false },
      { 'Set-Cookie': expiredAdminSessionCookie() },
    )
  }

  return jsonResponse(200, {
    authenticated: true,
    user: {
      email: admin.email,
      role: admin.role,
    },
  })
}

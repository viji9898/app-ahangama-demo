import type { Handler } from '@netlify/functions'
import { getAdminAuthConfig } from './_shared/config.js'
import { jsonResponse, methodNotAllowed } from './_shared/http.js'

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return methodNotAllowed()
  }

  const config = getAdminAuthConfig()
  return jsonResponse(200, { googleClientId: config.googleClientId })
}

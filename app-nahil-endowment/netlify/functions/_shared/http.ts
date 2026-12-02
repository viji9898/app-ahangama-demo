import type { HandlerEvent, HandlerResponse } from '@netlify/functions'

const JSON_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  headers: Record<string, string> = {},
): HandlerResponse {
  return {
    statusCode,
    headers: { ...JSON_HEADERS, ...headers },
    body: JSON.stringify(body),
  }
}

export function methodNotAllowed(): HandlerResponse {
  return jsonResponse(405, {
    error: {
      code: 'METHOD_NOT_ALLOWED',
      message: 'This request method is not supported.',
    },
  })
}

export function parseJsonBody(event: HandlerEvent): unknown {
  if (!event.body) {
    return null
  }

  return JSON.parse(event.body) as unknown
}

export function getClientAddress(event: HandlerEvent): string {
  return (
    event.headers['x-nf-client-connection-ip'] ||
    event.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    'unknown'
  )
}

export function getCookie(event: HandlerEvent, name: string): string | null {
  const cookieHeader = event.headers.cookie

  if (!cookieHeader) {
    return null
  }

  for (const segment of cookieHeader.split(';')) {
    const [key, ...valueParts] = segment.trim().split('=')
    if (key === name) {
      return decodeURIComponent(valueParts.join('='))
    }
  }

  return null
}

export function sessionCookie(token: string, maxAgeSeconds: number): string {
  const secure = process.env.CONTEXT === 'dev' ? '' : '; Secure'

  return (
    [
      `nwef_session=${encodeURIComponent(token)}`,
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      `Max-Age=${maxAgeSeconds}`,
    ].join('; ') + secure
  )
}

export function expiredSessionCookie(): string {
  const secure = process.env.CONTEXT === 'dev' ? '' : '; Secure'
  return (
    [
      'nwef_session=',
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      'Max-Age=0',
    ].join('; ') + secure
  )
}

import type { HandlerEvent } from '@netlify/functions'

const ADMIN_USER_PATH = /^\/api\/admin\/users\/([^/]+)$/

export function getAdminUserId(event: HandlerEvent): string | undefined {
  const pathname = event.rawUrl ? new URL(event.rawUrl).pathname : event.path
  return (
    pathname.match(ADMIN_USER_PATH)?.[1] ||
    event.queryStringParameters?.id ||
    undefined
  )
}

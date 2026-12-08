import type { HandlerEvent } from '@netlify/functions'

const ADMIN_APPLICATION_PATH = /^\/api\/admin\/applications\/([^/]+)$/

export function getAdminApplicationId(
  event: HandlerEvent,
): string | undefined {
  const pathname = event.rawUrl ? new URL(event.rawUrl).pathname : event.path
  return (
    pathname.match(ADMIN_APPLICATION_PATH)?.[1] ||
    event.queryStringParameters?.id ||
    undefined
  )
}

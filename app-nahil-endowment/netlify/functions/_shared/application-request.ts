import type { HandlerEvent } from '@netlify/functions'

const APPLICATION_PATH =
  /^\/api\/applications\/([^/]+)\/(?:child|guardian|stream|documents|review|submission)$/

export function getApplicationId(event: HandlerEvent): string | undefined {
  const pathname = event.rawUrl ? new URL(event.rawUrl).pathname : event.path
  const pathApplicationId = pathname.match(APPLICATION_PATH)?.[1]

  return pathApplicationId || event.queryStringParameters?.id || undefined
}

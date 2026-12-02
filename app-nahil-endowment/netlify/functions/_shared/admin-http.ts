import type { HandlerEvent } from '@netlify/functions'
import { getCookie } from './http.js'

const SECURE =
  process.env.CONTEXT === 'dev' || process.env.NETLIFY_DEV === 'true'
    ? ''
    : '; Secure'

function cookie(name: string, value: string, maxAge: number): string {
  return (
    [
      `${name}=${encodeURIComponent(value)}`,
      'HttpOnly',
      'Path=/',
      'SameSite=Strict',
      `Max-Age=${maxAge}`,
    ].join('; ') + SECURE
  )
}

export function adminChallengeCookie(token: string): string {
  return cookie('nwef_admin_challenge', token, 10 * 60)
}

export function adminSessionCookie(token: string): string {
  return cookie('nwef_admin_session', token, 8 * 60 * 60)
}

export function expiredAdminChallengeCookie(): string {
  return cookie('nwef_admin_challenge', '', 0)
}

export function expiredAdminSessionCookie(): string {
  return cookie('nwef_admin_session', '', 0)
}

export function getAdminChallengeToken(event: HandlerEvent): string | null {
  return getCookie(event, 'nwef_admin_challenge')
}

export function getAdminSessionToken(event: HandlerEvent): string | null {
  return getCookie(event, 'nwef_admin_session')
}

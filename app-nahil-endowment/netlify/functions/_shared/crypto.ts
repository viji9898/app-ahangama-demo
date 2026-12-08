import { createHmac, randomBytes, randomInt } from 'node:crypto'

export function createVerificationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashVerificationCode(
  secret: string,
  email: string,
  code: string,
): string {
  return createHmac('sha256', secret)
    .update(`verification:${email}:${code}`)
    .digest('hex')
}

export function hashSessionToken(secret: string, token: string): string {
  return createHmac('sha256', secret)
    .update(`session:${token}`)
    .digest('hex')
}

export function hashClientAddress(secret: string, address: string): string {
  return createHmac('sha256', secret)
    .update(`address:${address}`)
    .digest('hex')
}

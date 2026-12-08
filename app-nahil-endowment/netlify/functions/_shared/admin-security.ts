import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function encryptionKey(value: string): Buffer {
  const key = Buffer.from(value, 'base64')
  if (key.length !== 32) {
    throw new Error(
      'ADMIN_TOTP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.',
    )
  }
  return key
}

function base32Encode(value: Buffer): string {
  let bits = 0
  let buffer = 0
  let output = ''

  for (const byte of value) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(buffer >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(buffer << (5 - bits)) & 31]
  }
  return output
}

function base32Decode(value: string): Buffer {
  let bits = 0
  let buffer = 0
  const output: number[] = []

  for (const character of value.replaceAll('=', '').toUpperCase()) {
    const index = BASE32_ALPHABET.indexOf(character)
    if (index < 0) {
      throw new Error('Invalid base32 value.')
    }
    buffer = (buffer << 5) | index
    bits += 5
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(output)
}

function totpCode(secret: string, timestamp: number): string {
  const counter = Math.floor(timestamp / 30_000)
  const counterBuffer = Buffer.alloc(8)
  counterBuffer.writeBigUInt64BE(BigInt(counter))
  const digest = createHmac('sha1', base32Decode(secret))
    .update(counterBuffer)
    .digest()
  const offset = digest[digest.length - 1] & 0x0f
  const value =
    (((digest[offset] & 0x7f) << 24) |
      ((digest[offset + 1] & 0xff) << 16) |
      ((digest[offset + 2] & 0xff) << 8) |
      (digest[offset + 3] & 0xff)) %
    1_000_000
  return value.toString().padStart(6, '0')
}

export function createTotpSecret(): string {
  return base32Encode(randomBytes(20))
}

export function verifyTotp(secret: string, code: string): boolean {
  const received = Buffer.from(code)
  return [-1, 0, 1].some((window) => {
    const expected = Buffer.from(totpCode(secret, Date.now() + window * 30_000))
    return (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    )
  })
}

export function encryptTotpSecret(secret: string, keyValue: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(keyValue), iv)
  const encrypted = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ])
  return [
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.')
}

export function decryptTotpSecret(value: string, keyValue: string): string {
  const [ivValue, tagValue, encryptedValue] = value.split('.')
  if (!ivValue || !tagValue || !encryptedValue) {
    throw new Error('Invalid encrypted TOTP secret.')
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(keyValue),
    Buffer.from(ivValue, 'base64url'),
  )
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'))
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

export function createAdminToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashAdminToken(secret: string, token: string): string {
  return createHmac('sha256', secret)
    .update(`admin-token:${token}`)
    .digest('hex')
}

export function createRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => {
    const value = randomBytes(5).toString('hex').toUpperCase()
    return `${value.slice(0, 5)}-${value.slice(5)}`
  })
}

export function hashRecoveryCode(secret: string, code: string): string {
  return createHmac('sha256', secret)
    .update(`admin-recovery:${code.toUpperCase()}`)
    .digest('hex')
}

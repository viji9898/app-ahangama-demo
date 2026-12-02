import { timingSafeEqual } from 'node:crypto'
import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getSessionConfig } from './_shared/config.js'
import {
  createSessionToken,
  hashSessionToken,
  hashVerificationCode,
} from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
  sessionCookie,
} from './_shared/http.js'

const verifySchema = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{6}$/),
})

const INVALID_CODE_RESPONSE = {
  error: {
    code: 'INVALID_CODE',
    message: 'The code is incorrect or has expired. Request a new code.',
  },
}

const SESSION_DURATION_HOURS = 24

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  let parsedBody: unknown
  try {
    parsedBody = parseJsonBody(event)
  } catch {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_JSON',
        message: 'The request body must contain valid JSON.',
      },
    })
  }

  const input = verifySchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, INVALID_CODE_RESPONSE)
  }

  const config = getSessionConfig()
  const sql = createDatabase(config.databaseUrl)
  const email = input.data.email.toLowerCase()
  const rows = await sql`
    SELECT id, code_hash, attempts
    FROM applicant_verification_codes
    WHERE email = ${email}
      AND consumed_at IS NULL
      AND expires_at > NOW()
      AND attempts < 5
    ORDER BY created_at DESC
    LIMIT 1
  `

  const verification = rows[0]
  if (!verification) {
    return jsonResponse(401, INVALID_CODE_RESPONSE)
  }

  const expectedHash = Buffer.from(String(verification.code_hash), 'hex')
  const receivedHash = Buffer.from(
    hashVerificationCode(config.authSecret, email, input.data.code),
    'hex',
  )
  const codeMatches =
    expectedHash.length === receivedHash.length &&
    timingSafeEqual(expectedHash, receivedHash)

  if (!codeMatches) {
    await sql`
      UPDATE applicant_verification_codes
      SET attempts = attempts + 1
      WHERE id = ${String(verification.id)}::uuid
    `
    return jsonResponse(401, INVALID_CODE_RESPONSE)
  }

  const sessionToken = createSessionToken()
  const sessionHash = hashSessionToken(config.authSecret, sessionToken)

  const createdSession = await sql`
    WITH consumed_code AS (
      UPDATE applicant_verification_codes
      SET consumed_at = NOW()
      WHERE id = ${String(verification.id)}::uuid
        AND consumed_at IS NULL
      RETURNING email
    ),
    upserted_user AS (
      INSERT INTO applicant_users (email, last_signed_in_at)
      SELECT email, NOW()
      FROM consumed_code
      ON CONFLICT (email)
      DO UPDATE SET
        updated_at = NOW(),
        last_signed_in_at = NOW()
      RETURNING id
    )
    INSERT INTO applicant_sessions (user_id, token_hash, expires_at)
    SELECT
      id,
      ${sessionHash},
      NOW() + (${SESSION_DURATION_HOURS} * INTERVAL '1 hour')
    FROM upserted_user
    RETURNING id
  `

  if (!createdSession[0]) {
    return jsonResponse(409, {
      error: {
        code: 'CODE_ALREADY_USED',
        message: 'This code has already been used. Request a new code.',
      },
    })
  }

  return jsonResponse(
    200,
    {
      message: 'You are signed in.',
      user: { email },
    },
    {
      'Set-Cookie': sessionCookie(
        sessionToken,
        SESSION_DURATION_HOURS * 60 * 60,
      ),
    },
  )
}

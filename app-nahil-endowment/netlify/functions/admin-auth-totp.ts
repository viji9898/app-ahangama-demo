import type { Handler } from '@netlify/functions'
import QRCode from 'qrcode'
import { z } from 'zod'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import {
  createAdminToken,
  createRecoveryCodes,
  createTotpSecret,
  decryptTotpSecret,
  encryptTotpSecret,
  hashAdminToken,
  hashRecoveryCode,
  verifyTotp,
} from './_shared/admin-security.js'
import {
  adminSessionCookie,
  getAdminChallengeToken,
} from './_shared/admin-http.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('begin-enrollment') }),
  z.object({
    action: z.literal('verify'),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(?:\d{6}|[A-F0-9]{5}-[A-F0-9]{5})$/),
  }),
])

const INVALID_CHALLENGE = {
  error: {
    code: 'ADMIN_CHALLENGE_EXPIRED',
    message: 'Your administrator sign-in expired. Start again with Google.',
  },
}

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
  const input = inputSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_AUTHENTICATOR_CODE',
        message: 'Enter a valid six-digit authenticator or recovery code.',
      },
    })
  }

  const challengeToken = getAdminChallengeToken(event)
  if (!challengeToken) {
    return jsonResponse(401, INVALID_CHALLENGE)
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const challengeHash = hashAdminToken(
    config.authSecret,
    challengeToken,
  )
  const challenges = await sql`
    SELECT
      challenge.id,
      challenge.admin_user_id,
      challenge.pending_totp_secret_encrypted,
      challenge.attempts,
      admin.email,
      admin.role,
      admin.totp_secret_encrypted,
      admin.totp_enrolled_at
    FROM admin_login_challenges AS challenge
    JOIN admin_users AS admin ON admin.id = challenge.admin_user_id
    WHERE challenge.token_hash = ${challengeHash}
      AND challenge.consumed_at IS NULL
      AND challenge.expires_at > NOW()
      AND challenge.attempts < 5
      AND admin.status = 'active'
      AND admin.role = 'super_admin'
    LIMIT 1
  `
  const challenge = challenges[0]
  if (!challenge) {
    return jsonResponse(401, INVALID_CHALLENGE)
  }

  if (input.data.action === 'begin-enrollment') {
    if (challenge.totp_enrolled_at) {
      return jsonResponse(409, {
        error: {
          code: 'TOTP_ALREADY_ENROLLED',
          message: 'An authenticator is already enrolled for this account.',
        },
      })
    }

    let encryptedSecret = challenge.pending_totp_secret_encrypted
      ? String(challenge.pending_totp_secret_encrypted)
      : ''
    let secret: string
    if (encryptedSecret) {
      secret = decryptTotpSecret(
        encryptedSecret,
        config.totpEncryptionKey,
      )
    } else {
      secret = createTotpSecret()
      encryptedSecret = encryptTotpSecret(
        secret,
        config.totpEncryptionKey,
      )
      await sql`
        UPDATE admin_login_challenges
        SET pending_totp_secret_encrypted = ${encryptedSecret}
        WHERE id = ${String(challenge.id)}::uuid
      `
    }

    const accountLabel = `NWEF Admin:${String(challenge.email)}`
    const uri =
      `otpauth://totp/${encodeURIComponent(accountLabel)}` +
      `?secret=${secret}&issuer=${encodeURIComponent('NWEF Admin')}` +
      '&algorithm=SHA1&digits=6&period=30'
    const qrCodeDataUrl = await QRCode.toDataURL(uri, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
    })

    return jsonResponse(200, {
      qrCodeDataUrl,
      manualKey: secret,
      account: String(challenge.email),
    })
  }

  const clientAddressHash = hashClientAddress(
    config.authSecret,
    getClientAddress(event),
  )
  const isEnrollment = !challenge.totp_enrolled_at
  const encryptedSecret = isEnrollment
    ? challenge.pending_totp_secret_encrypted
    : challenge.totp_secret_encrypted
  if (!encryptedSecret) {
    return jsonResponse(409, {
      error: {
        code: 'TOTP_ENROLLMENT_REQUIRED',
        message: 'Set up your authenticator before entering a code.',
      },
    })
  }

  let verified = false
  let recoveryCodeId: string | null = null
  if (/^\d{6}$/.test(input.data.code)) {
    const secret = decryptTotpSecret(
      String(encryptedSecret),
      config.totpEncryptionKey,
    )
    verified = verifyTotp(secret, input.data.code)
  } else if (!isEnrollment) {
    const codeHash = hashRecoveryCode(
      config.authSecret,
      input.data.code,
    )
    const recoveryCodes = await sql`
      SELECT id
      FROM admin_recovery_codes
      WHERE admin_user_id = ${String(challenge.admin_user_id)}::uuid
        AND code_hash = ${codeHash}
        AND consumed_at IS NULL
      LIMIT 1
    `
    recoveryCodeId = recoveryCodes[0]
      ? String(recoveryCodes[0].id)
      : null
    verified = Boolean(recoveryCodeId)
  }

  if (!verified) {
    await sql`
      WITH updated_challenge AS (
        UPDATE admin_login_challenges
        SET attempts = attempts + 1
        WHERE id = ${String(challenge.id)}::uuid
      )
      INSERT INTO admin_audit_events (
        admin_user_id,
        action,
        client_address_hash,
        metadata
      )
      VALUES (
        ${String(challenge.admin_user_id)}::uuid,
        'admin.auth.totp_failed',
        ${clientAddressHash},
        ${JSON.stringify({
          remainingAttempts: Math.max(0, 4 - Number(challenge.attempts)),
        })}::jsonb
      )
    `
    return jsonResponse(401, {
      error: {
        code: 'INVALID_AUTHENTICATOR_CODE',
        message: 'The authenticator code is incorrect or expired.',
      },
    })
  }

  const sessionToken = createAdminToken()
  const sessionHash = hashAdminToken(config.authSecret, sessionToken)
  const recoveryCodes = isEnrollment ? createRecoveryCodes() : []
  const recoveryRows = recoveryCodes.map((code) => ({
    code_hash: hashRecoveryCode(config.authSecret, code),
  }))

  const created = await sql`
    WITH consumed_challenge AS (
      UPDATE admin_login_challenges
      SET consumed_at = NOW()
      WHERE id = ${String(challenge.id)}::uuid
        AND consumed_at IS NULL
      RETURNING admin_user_id
    ),
    updated_admin AS (
      UPDATE admin_users AS admin
      SET
        totp_secret_encrypted = CASE
          WHEN ${isEnrollment}
            THEN ${String(encryptedSecret)}
          ELSE admin.totp_secret_encrypted
        END,
        totp_enrolled_at = CASE
          WHEN ${isEnrollment}
            THEN NOW()
          ELSE admin.totp_enrolled_at
        END,
        last_signed_in_at = NOW(),
        updated_at = NOW()
      WHERE admin.id IN (
        SELECT admin_user_id FROM consumed_challenge
      )
      RETURNING admin.id
    ),
    consumed_recovery_code AS (
      UPDATE admin_recovery_codes
      SET consumed_at = NOW()
      WHERE id = ${recoveryCodeId}::uuid
        AND consumed_at IS NULL
        AND admin_user_id IN (SELECT id FROM updated_admin)
      RETURNING id
    ),
    deleted_recovery_codes AS (
      DELETE FROM admin_recovery_codes
      WHERE ${isEnrollment}
        AND admin_user_id IN (SELECT id FROM updated_admin)
    ),
    inserted_recovery_codes AS (
      INSERT INTO admin_recovery_codes (
        admin_user_id,
        code_hash
      )
      SELECT updated_admin.id, recovery.code_hash
      FROM updated_admin
      CROSS JOIN jsonb_to_recordset(
        ${JSON.stringify(recoveryRows)}::jsonb
      ) AS recovery(code_hash TEXT)
      WHERE ${isEnrollment}
    ),
    created_session AS (
      INSERT INTO admin_sessions (
        admin_user_id,
        token_hash,
        expires_at
      )
      SELECT
        updated_admin.id,
        ${sessionHash},
        NOW() + INTERVAL '8 hours'
      FROM updated_admin
      WHERE ${recoveryCodeId}::uuid IS NULL
        OR EXISTS (SELECT 1 FROM consumed_recovery_code)
      RETURNING id, admin_user_id
    ),
    audit_event AS (
      INSERT INTO admin_audit_events (
        admin_user_id,
        action,
        client_address_hash,
        metadata
      )
      SELECT
        created_session.admin_user_id,
        'admin.auth.signed_in',
        ${clientAddressHash},
        ${JSON.stringify({
          method: recoveryCodeId ? 'recovery_code' : 'totp',
          enrolled: isEnrollment,
        })}::jsonb
      FROM created_session
    )
    SELECT id
    FROM created_session
  `

  if (!created[0]) {
    return jsonResponse(409, INVALID_CHALLENGE)
  }

  return jsonResponse(
    200,
    {
      user: {
        email: String(challenge.email),
        role: String(challenge.role),
      },
      recoveryCodes: isEnrollment ? recoveryCodes : undefined,
    },
    { 'Set-Cookie': adminSessionCookie(sessionToken) },
  )
}

import type { Handler } from '@netlify/functions'
import sendgrid from '@sendgrid/mail'
import { z } from 'zod'
import { getAuthConfig } from './_shared/config.js'
import {
  createVerificationCode,
  hashClientAddress,
  hashVerificationCode,
} from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
})

const GENERIC_RESPONSE = {
  message:
    'If the address can receive application emails, a sign-in code has been sent.',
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

  const input = requestSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_EMAIL',
        message: 'Enter a valid email address.',
      },
    })
  }

  const config = getAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const email = input.data.email.toLowerCase()
  const clientHash = hashClientAddress(config.authSecret, getClientAddress(event))

  const [emailRateLimit, clientRateLimit] = await Promise.all([
    sql`
      SELECT COUNT(*)::int AS count
      FROM applicant_verification_codes
      WHERE email = ${email}
        AND created_at > NOW() - INTERVAL '15 minutes'
    `,
    sql`
      SELECT COUNT(*)::int AS count
      FROM applicant_verification_codes
      WHERE request_ip_hash = ${clientHash}
        AND created_at > NOW() - INTERVAL '15 minutes'
    `,
  ])

  if (
    Number(emailRateLimit[0]?.count ?? 0) >= 5 ||
    Number(clientRateLimit[0]?.count ?? 0) >= 10
  ) {
    return jsonResponse(429, {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many codes were requested. Please wait and try again.',
      },
    })
  }

  const code = createVerificationCode()
  const codeHash = hashVerificationCode(config.authSecret, email, code)
  const inserted = await sql`
    INSERT INTO applicant_verification_codes (
      email,
      code_hash,
      request_ip_hash,
      expires_at
    )
    VALUES (
      ${email},
      ${codeHash},
      ${clientHash},
      NOW() + INTERVAL '10 minutes'
    )
    RETURNING id
  `
  const verificationId = String(inserted[0]?.id ?? '')

  sendgrid.setApiKey(config.sendgridApiKey)
  try {
    await sendgrid.send({
      to: email,
      from: {
        email: config.sendgridFromEmail,
        name: config.sendgridFromName,
      },
      subject: 'Your NWEF sign-in code',
      text: [
        `Your NWEF application sign-in code is ${code}.`,
        '',
        'This code expires in 10 minutes and can only be used once.',
        'If you did not request this code, you can ignore this email.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#13232f">
          <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#8f6c34">NWEF Applications</p>
          <h1 style="font-family:Georgia,serif;font-weight:400">Your sign-in code</h1>
          <p>Use this code to continue to the NWEF application portal:</p>
          <p style="font-size:32px;letter-spacing:8px;font-weight:700">${code}</p>
          <p>This code expires in 10 minutes and can only be used once.</p>
          <p style="color:#647077;font-size:13px">If you did not request this code, you can ignore this email.</p>
        </div>
      `,
    })
  } catch (error) {
    if (verificationId) {
      await sql`
        DELETE FROM applicant_verification_codes
        WHERE id = ${verificationId}::uuid
      `
    }
    console.error(
      'SendGrid failed to deliver a verification code',
      error instanceof Error ? error.message : 'Unknown delivery error',
    )
    return jsonResponse(502, {
      error: {
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'The sign-in email could not be sent. Please try again.',
      },
    })
  }

  return jsonResponse(202, GENERIC_RESPONSE)
}

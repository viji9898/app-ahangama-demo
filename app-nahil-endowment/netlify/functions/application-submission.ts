import type { Handler } from '@netlify/functions'
import sendgrid from '@sendgrid/mail'
import { z } from 'zod'
import { getAuthenticatedApplicant } from './_shared/applicant-auth.js'
import { getApplicationId } from './_shared/application-request.js'
import { getAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const DECLARATION_VERSION = 'NWEF-privacy-v1'
const applicationIdSchema = z.string().uuid()
const declarationSchema = z.object({
  signerName: z.string().trim().min(2).max(200),
  informationAccurate: z.literal(true),
  documentsGenuine: z.literal(true),
  dataProcessingConsent: z.literal(true),
  parentGuardianConfirmed: z.literal(true),
})

interface Readiness {
  childComplete: boolean
  guardianComplete: boolean
  siblingsComplete: boolean
  streamComplete: boolean
  documentsUploaded: boolean
  documentsClean: boolean
  readyForDeclaration: boolean
}

function readinessFromRow(row: Record<string, unknown>): Readiness {
  const readiness = {
    childComplete: Boolean(row.child_complete),
    guardianComplete: Boolean(row.guardian_complete),
    siblingsComplete: Boolean(row.siblings_complete),
    streamComplete: Boolean(row.stream_complete),
    documentsUploaded: Boolean(row.documents_uploaded),
    documentsClean: Boolean(row.documents_clean),
  }

  return {
    ...readiness,
    readyForDeclaration: Object.values(readiness).every(Boolean),
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function applicationResponse(row: Record<string, unknown>) {
  return {
    application: {
      id: String(row.id),
      stream: String(row.stream),
      status: String(row.status),
      completionPercentage: Number(row.completion_percentage),
      applicationNumber: row.application_number
        ? String(row.application_number)
        : null,
      submittedAt: row.submitted_at ? String(row.submitted_at) : null,
      childName: row.child_name ? String(row.child_name) : '',
      intake: {
        name: String(row.intake_name),
        year: Number(row.intake_year),
      },
    },
    declaration: row.signer_name
      ? {
          signerName: String(row.signer_name),
          version: String(row.declaration_version),
          acceptedAt: String(row.accepted_at),
        }
      : null,
    emailStatus: row.email_status ? String(row.email_status) : null,
    readiness: readinessFromRow(row),
    declarationVersion: DECLARATION_VERSION,
  }
}

async function loadSubmission(
  applicationId: string,
  applicantId: string,
) {
  const config = getAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const rows = await sql`
    SELECT
      a.id,
      a.stream,
      a.status,
      a.completion_percentage,
      a.application_number,
      a.submitted_at,
      i.name AS intake_name,
      i.year AS intake_year,
      c.full_name AS child_name,
      d.signer_name,
      d.declaration_version,
      d.accepted_at,
      e.status AS email_status,
      (
        c.full_name IS NOT NULL
        AND c.date_of_birth IS NOT NULL
        AND c.current_school IS NOT NULL
        AND c.current_grade IS NOT NULL
        AND c.trinity_grade IS NOT NULL
        AND c.attendance_type IS NOT NULL
      ) AS child_complete,
      (
        g.full_name IS NOT NULL
        AND g.relationship IS NOT NULL
        AND g.identity_document_type IS NOT NULL
        AND g.identity_document_number IS NOT NULL
        AND g.address IS NOT NULL
        AND g.mobile_number IS NOT NULL
        AND g.email IS NOT NULL
      ) AS guardian_complete,
      NOT EXISTS (
        SELECT 1
        FROM application_siblings AS sibling
        WHERE sibling.application_id = a.id
          AND (
            sibling.full_name IS NULL
            OR sibling.school IS NULL
            OR sibling.has_other_nwef_application IS NULL
          )
      ) AS siblings_complete,
      CASE
        WHEN a.stream = 'A' THEN (
          sd.old_trinitian_name IS NOT NULL
          AND sd.trinity_joined_year IS NOT NULL
          AND sd.trinity_left_year IS NOT NULL


          AND (
            sd.support_tuition
            OR sd.support_boarding
            OR sd.support_books
            OR sd.support_uniform
            OR (sd.support_other AND sd.support_other_details IS NOT NULL)
          )
        )
        ELSE (
          sd.sports IS NOT NULL
          AND sd.position_event IS NOT NULL
          AND sd.competition_level IS NOT NULL
          AND sd.best_results IS NOT NULL
          AND sd.current_coach_name IS NOT NULL
          AND sd.current_coach_contact IS NOT NULL



        )
      END AS stream_complete,
      NOT EXISTS (
        SELECT 1
        FROM unnest(
          CASE WHEN a.stream = 'A'
            THEN ARRAY[
              'birth_certificate',
              'guardian_identity',
              'latest_school_report',
              'child_photo',
              'old_trinitian_proof'
            ]::text[]
            ELSE ARRAY[
              'birth_certificate',
              'guardian_identity',
              'latest_school_report',
              'child_photo',
              'sporting_evidence',
              'coach_reference'
            ]::text[]
          END
        ) AS required(document_type)
        LEFT JOIN application_documents AS document
          ON document.application_id = a.id
          AND document.document_type = required.document_type
        WHERE document.id IS NULL OR document.status <> 'uploaded'
      ) AS documents_uploaded,
      NOT EXISTS (
        SELECT 1
        FROM unnest(
          CASE WHEN a.stream = 'A'
            THEN ARRAY[
              'birth_certificate',
              'guardian_identity',
              'latest_school_report',
              'child_photo',
              'old_trinitian_proof'
            ]::text[]
            ELSE ARRAY[
              'birth_certificate',
              'guardian_identity',
              'latest_school_report',
              'child_photo',
              'sporting_evidence',
              'coach_reference'
            ]::text[]
          END
        ) AS required(document_type)
        LEFT JOIN application_documents AS document
          ON document.application_id = a.id
          AND document.document_type = required.document_type
        WHERE document.id IS NULL OR document.scan_status <> 'clean'
      ) AS documents_clean
    FROM applications AS a
    JOIN intakes AS i ON i.id = a.intake_id
    LEFT JOIN application_children AS c ON c.application_id = a.id
    LEFT JOIN application_guardians AS g ON g.application_id = a.id
    LEFT JOIN application_stream_details AS sd ON sd.application_id = a.id
    LEFT JOIN application_declarations AS d ON d.application_id = a.id
    LEFT JOIN application_submission_emails AS e ON e.application_id = a.id
    WHERE a.id = ${applicationId}::uuid
      AND a.applicant_user_id = ${applicantId}::uuid
    LIMIT 1
  `

  return { config, sql, row: rows[0] }
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const applicant = await getAuthenticatedApplicant(event)
  if (!applicant) {
    return jsonResponse(401, {
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Sign in to access this application.',
      },
    })
  }

  const applicationId = applicationIdSchema.safeParse(
    getApplicationId(event),
  )
  if (!applicationId.success) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  const loaded = await loadSubmission(applicationId.data, applicant.id)
  if (!loaded.row) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  if (event.httpMethod === 'GET') {
    return jsonResponse(200, applicationResponse(loaded.row))
  }

  if (loaded.row.status === 'submitted') {
    return jsonResponse(200, {
      ...applicationResponse(loaded.row),
      alreadySubmitted: true,
    })
  }

  const readiness = readinessFromRow(loaded.row)
  if (!readiness.readyForDeclaration) {
    return jsonResponse(409, {
      error: {
        code: 'APPLICATION_NOT_READY',
        message:
          'Complete every required section and wait for all document security scans before submitting.',
      },
      readiness,
    })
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

  const input = declarationSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_DECLARATION',
        message:
          input.error.issues[0]?.message ||
          'Accept every declaration and enter your full name.',
      },
    })
  }

  const clientAddressHash = hashClientAddress(
    loaded.config.authSecret,
    getClientAddress(event),
  )
  const submittedRows = await loaded.sql`
    WITH candidate AS (
      SELECT
        a.id,
        a.stream,
        i.year AS intake_year,
        (
          c.full_name IS NOT NULL
          AND c.date_of_birth IS NOT NULL
          AND c.current_school IS NOT NULL
          AND c.current_grade IS NOT NULL
          AND c.trinity_grade IS NOT NULL
          AND c.attendance_type IS NOT NULL
          AND g.full_name IS NOT NULL
          AND g.relationship IS NOT NULL
          AND g.identity_document_type IS NOT NULL
          AND g.identity_document_number IS NOT NULL
          AND g.address IS NOT NULL
          AND g.mobile_number IS NOT NULL
          AND g.email IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM application_siblings AS sibling
            WHERE sibling.application_id = a.id
              AND (
                sibling.full_name IS NULL
                OR sibling.school IS NULL
                OR sibling.has_other_nwef_application IS NULL
              )
          )
          AND CASE
            WHEN a.stream = 'A' THEN (
              sd.old_trinitian_name IS NOT NULL
              AND sd.trinity_joined_year IS NOT NULL
              AND sd.trinity_left_year IS NOT NULL


              AND (
                sd.support_tuition
                OR sd.support_boarding
                OR sd.support_books
                OR sd.support_uniform
                OR (
                  sd.support_other
                  AND sd.support_other_details IS NOT NULL
                )
              )
            )
            ELSE (
              sd.sports IS NOT NULL
              AND sd.position_event IS NOT NULL
              AND sd.competition_level IS NOT NULL
              AND sd.best_results IS NOT NULL
              AND sd.current_coach_name IS NOT NULL
              AND sd.current_coach_contact IS NOT NULL



            )
          END
          AND NOT EXISTS (
            SELECT 1
            FROM unnest(
              CASE WHEN a.stream = 'A'
                THEN ARRAY[
                  'birth_certificate',
                  'guardian_identity',
                  'latest_school_report',
                  'child_photo',
                  'old_trinitian_proof'
                ]::text[]
                ELSE ARRAY[
                  'birth_certificate',
                  'guardian_identity',
                  'latest_school_report',
                  'child_photo',
                  'sporting_evidence',
                  'coach_reference'
                ]::text[]
              END
            ) AS required(document_type)
            LEFT JOIN application_documents AS document
              ON document.application_id = a.id
              AND document.document_type = required.document_type
            WHERE document.id IS NULL
              OR document.status <> 'uploaded'
              OR document.scan_status <> 'clean'
          )
        ) AS ready
      FROM applications AS a
      JOIN intakes AS i ON i.id = a.intake_id
      LEFT JOIN application_children AS c ON c.application_id = a.id
      LEFT JOIN application_guardians AS g ON g.application_id = a.id
      LEFT JOIN application_stream_details AS sd ON sd.application_id = a.id
      WHERE a.id = ${applicationId.data}::uuid
        AND a.applicant_user_id = ${applicant.id}::uuid
        AND a.status = 'draft'
    ),
    submitted AS (
      UPDATE applications AS application
      SET
        status = 'submitted',
        current_step = 'confirmation',
        completion_percentage = 100,
        application_number =
          'NWEF-' || candidate.intake_year::text || '-'
          || candidate.stream || '-'
          || LPAD(nextval('application_number_sequence')::text, 6, '0'),
        submitted_at = NOW(),
        updated_at = NOW()
      FROM candidate
      WHERE application.id = candidate.id
        AND candidate.ready
        AND application.status = 'draft'
      RETURNING
        application.id,
        application.application_number,
        application.submitted_at
    ),
    declaration AS (
      INSERT INTO application_declarations (
        application_id,
        signer_user_id,
        signer_name,
        information_accurate,
        documents_genuine,
        data_processing_consent,
        declaration_version,
        parent_guardian_confirmed,
        client_address_hash
      )
      SELECT
        submitted.id,
        ${applicant.id}::uuid,
        ${input.data.signerName},
        TRUE,
        TRUE,
        TRUE,
        ${DECLARATION_VERSION},
        TRUE,
        ${clientAddressHash}
      FROM submitted
      RETURNING accepted_at
    ),
    queued_email AS (
      INSERT INTO application_submission_emails (
        application_id,
        recipient_email
      )
      SELECT submitted.id, ${applicant.email}
      FROM submitted
      ON CONFLICT (application_id) DO NOTHING
    )
    SELECT
      submitted.id,
      submitted.application_number,
      submitted.submitted_at,
      declaration.accepted_at
    FROM submitted
    CROSS JOIN declaration
  `

  if (!submittedRows[0]) {
    const current = await loadSubmission(applicationId.data, applicant.id)
    if (current.row?.status === 'submitted') {
      return jsonResponse(200, {
        ...applicationResponse(current.row),
        alreadySubmitted: true,
      })
    }
    return jsonResponse(409, {
      error: {
        code: 'APPLICATION_CHANGED',
        message:
          'The application changed before submission. Review it again and retry.',
      },
    })
  }

  const applicationNumber = String(submittedRows[0].application_number)
  const submittedAt = String(submittedRows[0].submitted_at)
  const childName = loaded.row.child_name
    ? String(loaded.row.child_name)
    : 'the applicant'

  sendgrid.setApiKey(loaded.config.sendgridApiKey)
  let emailStatus = 'sent'
  try {
    await sendgrid.send({
      to: applicant.email,
      from: {
        email: loaded.config.sendgridFromEmail,
        name: loaded.config.sendgridFromName,
      },
      subject: `NWEF application ${applicationNumber} submitted`,
      text: [
        'Your NWEF application has been submitted successfully.',
        '',
        `Application number: ${applicationNumber}`,
        `Applicant: ${childName}`,
        `Submitted: ${submittedAt}`,
        '',
        'Keep this application number for your records. The fund may contact you if additional information is required.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#13232f">
          <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#8f6c34">NWEF Applications</p>
          <h1 style="font-family:Georgia,serif;font-weight:400">Application submitted</h1>
          <p>Your application for ${escapeHtml(childName)} has been submitted successfully.</p>
          <div style="padding:18px;background:#f7f3ea;border-left:3px solid #b8965b">
            <strong>Application number</strong>
            <p style="font-size:22px;margin:8px 0 0">${escapeHtml(applicationNumber)}</p>
          </div>
          <p>Keep this application number for your records. The fund may contact you if additional information is required.</p>
        </div>
      `,
    })
    await loaded.sql`
      UPDATE application_submission_emails
      SET
        status = 'sent',
        attempt_count = attempt_count + 1,
        last_error = NULL,
        sent_at = NOW(),
        updated_at = NOW()
      WHERE application_id = ${applicationId.data}::uuid
    `
  } catch (error) {
    emailStatus = 'failed'
    const message =
      error instanceof Error ? error.message.slice(0, 1000) : 'Unknown error'
    console.error('SendGrid failed to deliver submission confirmation.', message)
    await loaded.sql`
      UPDATE application_submission_emails
      SET
        status = 'failed',
        attempt_count = attempt_count + 1,
        last_error = ${message},
        updated_at = NOW()
      WHERE application_id = ${applicationId.data}::uuid
    `
  }

  return jsonResponse(200, {
    application: {
      id: applicationId.data,
      status: 'submitted',
      completionPercentage: 100,
      applicationNumber,
      submittedAt,
      childName,
      stream: String(loaded.row.stream),
      intake: {
        name: String(loaded.row.intake_name),
        year: Number(loaded.row.intake_year),
      },
    },
    declaration: {
      signerName: input.data.signerName,
      version: DECLARATION_VERSION,
      acceptedAt: String(submittedRows[0].accepted_at),
    },
    emailStatus,
  })
}

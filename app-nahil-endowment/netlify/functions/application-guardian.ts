import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getAuthenticatedApplicant } from './_shared/applicant-auth.js'
import { getApplicationId } from './_shared/application-request.js'
import { getSessionConfig } from './_shared/config.js'
import { createDatabase } from './_shared/database.js'
import {
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const applicationIdSchema = z.string().uuid()
const guardianSchema = z.object({
  fullName: z.string().trim().max(200),
  relationship: z.enum(['', 'mother', 'father', 'legal_guardian']),
  identityDocumentType: z.enum(['', 'nic', 'passport']),
  identityDocumentNumber: z.string().trim().max(100),
  address: z.string().trim().max(1000),
  mobileNumber: z
    .string()
    .trim()
    .max(30)
    .refine(
      (value) => !value || /^[+()\-\s\d]+$/.test(value),
      'Enter a valid mobile number.',
    ),
  email: z
    .string()
    .trim()
    .max(254)
    .refine(
      (value) => !value || z.email().safeParse(value).success,
      'Enter a valid email address.',
    ),
  occupation: z.string().trim().max(200),
  currentStep: z.enum(['child', 'guardian', 'stream', 'documents']).optional(),
})

function optionalValue(value: string): string | null {
  return value || null
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'PATCH') {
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

  const { databaseUrl } = getSessionConfig()
  const sql = createDatabase(databaseUrl)

  if (event.httpMethod === 'GET') {
    const rows = await sql`
      SELECT
        a.id,
        a.stream,
        a.status,
        a.completion_percentage,
        g.full_name,
        g.relationship,
        g.identity_document_type,
        g.identity_document_number,
        g.address,
        g.mobile_number,
        COALESCE(g.email, u.email) AS email,
        g.occupation
      FROM applications AS a
      JOIN applicant_users AS u ON u.id = a.applicant_user_id
      LEFT JOIN application_guardians AS g ON g.application_id = a.id
      WHERE a.id = ${applicationId.data}::uuid
        AND a.applicant_user_id = ${applicant.id}::uuid
      LIMIT 1
    `

    if (!rows[0]) {
      return jsonResponse(404, {
        error: {
          code: 'APPLICATION_NOT_FOUND',
          message: 'The application could not be found.',
        },
      })
    }

    const application = rows[0]
    return jsonResponse(200, {
      application: {
        id: String(application.id),
        stream: String(application.stream),
        status: String(application.status),
        completionPercentage: Number(application.completion_percentage),
      },
      guardian: {
        fullName: application.full_name ? String(application.full_name) : '',
        relationship: application.relationship
          ? String(application.relationship)
          : '',
        identityDocumentType: application.identity_document_type
          ? String(application.identity_document_type)
          : '',
        identityDocumentNumber: application.identity_document_number
          ? String(application.identity_document_number)
          : '',
        address: application.address ? String(application.address) : '',
        mobileNumber: application.mobile_number
          ? String(application.mobile_number)
          : '',
        email: application.email ? String(application.email) : applicant.email,
        occupation: application.occupation
          ? String(application.occupation)
          : '',
      },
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

  const input = guardianSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_GUARDIAN_DETAILS',
        message:
          input.error.issues[0]?.message ||
          'Review the parent or guardian details and try again.',
      },
    })
  }

  const guardian = input.data
  const sectionComplete = Boolean(
    guardian.fullName &&
      guardian.relationship &&
      guardian.identityDocumentType &&
      guardian.identityDocumentNumber &&
      guardian.address &&
      guardian.mobileNumber &&
      guardian.email,
  )

  const rows = await sql`
    WITH owned_application AS (
      SELECT id
      FROM applications
      WHERE id = ${applicationId.data}::uuid
        AND applicant_user_id = ${applicant.id}::uuid
        AND status = 'draft'
    ),
    saved_guardian AS (
      INSERT INTO application_guardians (
        application_id,
        full_name,
        relationship,
        identity_document_type,
        identity_document_number,
        address,
        mobile_number,
        email,
        occupation
      )
      SELECT
        id,
        ${optionalValue(guardian.fullName)},
        ${optionalValue(guardian.relationship)},
        ${optionalValue(guardian.identityDocumentType)},
        ${optionalValue(guardian.identityDocumentNumber)},
        ${optionalValue(guardian.address)},
        ${optionalValue(guardian.mobileNumber)},
        ${optionalValue(guardian.email)},
        ${optionalValue(guardian.occupation)}
      FROM owned_application
      ON CONFLICT (application_id)
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        relationship = EXCLUDED.relationship,
        identity_document_type = EXCLUDED.identity_document_type,
        identity_document_number = EXCLUDED.identity_document_number,
        address = EXCLUDED.address,
        mobile_number = EXCLUDED.mobile_number,
        email = EXCLUDED.email,
        occupation = EXCLUDED.occupation,
        updated_at = NOW()
      RETURNING application_id
    )
    UPDATE applications AS a
    SET
      current_step = ${guardian.currentStep || 'guardian'},
      completion_percentage =
        CASE WHEN EXISTS (
          SELECT 1
          FROM application_children AS c
          WHERE c.application_id = a.id
            AND c.full_name IS NOT NULL
            AND c.date_of_birth IS NOT NULL
            AND c.current_school IS NOT NULL
            AND c.current_grade IS NOT NULL
            AND c.trinity_grade IS NOT NULL
            AND c.attendance_type IS NOT NULL
        ) THEN 17 ELSE 0 END
        + ${sectionComplete ? 17 : 0}
        + CASE WHEN EXISTS (
          SELECT 1
          FROM application_stream_details AS d
          WHERE d.application_id = a.id
            AND (
              (
                a.stream = 'A'
                AND d.old_trinitian_name IS NOT NULL
                AND d.trinity_joined_year IS NOT NULL
                AND d.trinity_left_year IS NOT NULL
                AND d.old_trinitian_admission_number IS NOT NULL
                AND d.trinity_house IS NOT NULL
                AND (
                  d.support_tuition
                  OR d.support_boarding
                  OR d.support_books
                  OR d.support_uniform
                  OR (
                    d.support_other
                    AND d.support_other_details IS NOT NULL
                  )
                )
              )
              OR (
                a.stream = 'B'
                AND d.sports IS NOT NULL
                AND d.position_event IS NOT NULL
                AND d.competition_level IS NOT NULL
                AND d.best_results IS NOT NULL
                AND d.current_coach_name IS NOT NULL
                AND d.current_coach_contact IS NOT NULL
                AND d.profile_links IS NOT NULL
                AND d.trinity_recruiter_name IS NOT NULL
                AND d.first_recruitment_contact_date IS NOT NULL
              )
            )
        ) THEN 17 ELSE 0 END
        + CASE WHEN (
          SELECT COUNT(*)
          FROM application_documents AS required_document
          WHERE required_document.application_id = a.id
            AND required_document.status = 'uploaded'
            AND required_document.document_type = ANY(
              CASE
                WHEN a.stream = 'A'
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
            )
        ) = CASE WHEN a.stream = 'A' THEN 5 ELSE 6 END
          THEN 17 ELSE 0 END,
      updated_at = NOW()
    WHERE a.id IN (SELECT application_id FROM saved_guardian)
    RETURNING a.id, a.completion_percentage, a.updated_at
  `

  if (!rows[0]) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  return jsonResponse(200, {
    message: 'Parent or guardian details saved.',
    completionPercentage: Number(rows[0].completion_percentage),
    updatedAt: String(rows[0].updated_at),
  })
}

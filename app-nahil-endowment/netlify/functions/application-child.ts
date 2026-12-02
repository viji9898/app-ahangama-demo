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
const childSchema = z.object({
  fullName: z.string().trim().max(200),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$|^$/)
    .refine((value) => !value || new Date(`${value}T00:00:00Z`) <= new Date(), {
      message: 'Date of birth cannot be in the future.',
    }),
  currentSchool: z.string().trim().max(200),
  currentGrade: z.string().trim().max(50),
  trinityGrade: z.string().trim().max(50),
  trinityAdmissionNumber: z.string().trim().max(100),
  attendanceType: z.enum(['', 'day', 'boarder']),
  currentStep: z.enum(['child', 'guardian', 'stream', 'documents']).optional(),
})

function optionalValue(value: string): string | null {
  return value || null
}

function formatDateValue(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const dateText = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(dateText)) {
    return dateText.slice(0, 10)
  }

  const parsedDate = new Date(dateText)
  return Number.isNaN(parsedDate.getTime())
    ? ''
    : parsedDate.toISOString().slice(0, 10)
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
        c.full_name,
        c.date_of_birth,
        c.current_school,
        c.current_grade,
        c.trinity_grade,
        c.trinity_admission_number,
        c.attendance_type
      FROM applications AS a
      LEFT JOIN application_children AS c ON c.application_id = a.id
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
      child: {
        fullName: application.full_name ? String(application.full_name) : '',
        dateOfBirth: application.date_of_birth
          ? formatDateValue(application.date_of_birth)
          : '',
        currentSchool: application.current_school
          ? String(application.current_school)
          : '',
        currentGrade: application.current_grade
          ? String(application.current_grade)
          : '',
        trinityGrade: application.trinity_grade
          ? String(application.trinity_grade)
          : '',
        trinityAdmissionNumber: application.trinity_admission_number
          ? String(application.trinity_admission_number)
          : '',
        attendanceType: application.attendance_type
          ? String(application.attendance_type)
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

  const input = childSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_CHILD_DETAILS',
        message:
          input.error.issues[0]?.message ||
          'Review the child details and try again.',
      },
    })
  }

  const child = input.data
  const sectionComplete = Boolean(
    child.fullName &&
      child.dateOfBirth &&
      child.currentSchool &&
      child.currentGrade &&
      child.trinityGrade &&
      child.attendanceType,
  )
  const completionPercentage = sectionComplete ? 17 : 0

  const rows = await sql`
    WITH owned_application AS (
      SELECT id
      FROM applications
      WHERE id = ${applicationId.data}::uuid
        AND applicant_user_id = ${applicant.id}::uuid
        AND status = 'draft'
    ),
    saved_child AS (
      INSERT INTO application_children (
        application_id,
        full_name,
        date_of_birth,
        current_school,
        current_grade,
        trinity_grade,
        trinity_admission_number,
        attendance_type
      )
      SELECT
        id,
        ${optionalValue(child.fullName)},
        ${optionalValue(child.dateOfBirth)}::date,
        ${optionalValue(child.currentSchool)},
        ${optionalValue(child.currentGrade)},
        ${optionalValue(child.trinityGrade)},
        ${optionalValue(child.trinityAdmissionNumber)},
        ${optionalValue(child.attendanceType)}
      FROM owned_application
      ON CONFLICT (application_id)
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        date_of_birth = EXCLUDED.date_of_birth,
        current_school = EXCLUDED.current_school,
        current_grade = EXCLUDED.current_grade,
        trinity_grade = EXCLUDED.trinity_grade,
        trinity_admission_number = EXCLUDED.trinity_admission_number,
        attendance_type = EXCLUDED.attendance_type,
        updated_at = NOW()
      RETURNING application_id
    )
    UPDATE applications
    SET
      current_step = ${child.currentStep || 'child'},
      completion_percentage = ${completionPercentage}
        + CASE WHEN EXISTS (
          SELECT 1
          FROM application_guardians AS g
          WHERE g.application_id = applications.id
            AND g.full_name IS NOT NULL
            AND g.relationship IS NOT NULL
            AND g.identity_document_type IS NOT NULL
            AND g.identity_document_number IS NOT NULL
            AND g.address IS NOT NULL
            AND g.mobile_number IS NOT NULL
            AND g.email IS NOT NULL
        ) THEN 17 ELSE 0 END
        + CASE WHEN EXISTS (
          SELECT 1
          FROM application_stream_details AS d
          WHERE d.application_id = applications.id
            AND (
              (
                applications.stream = 'A'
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
                applications.stream = 'B'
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
          WHERE required_document.application_id = applications.id
            AND required_document.status = 'uploaded'
            AND required_document.document_type = ANY(
              CASE
                WHEN applications.stream = 'A'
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
        ) = CASE WHEN applications.stream = 'A' THEN 5 ELSE 6 END
          THEN 17 ELSE 0 END,
      updated_at = NOW()
    WHERE applications.id IN (SELECT application_id FROM saved_child)
    RETURNING
      applications.id,
      applications.completion_percentage,
      applications.updated_at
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
    message: 'Child details saved.',
    completionPercentage: Number(rows[0].completion_percentage),
    updatedAt: String(rows[0].updated_at),
  })
}

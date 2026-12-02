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
const yearSchema = z.string().regex(/^\d{4}$|^$/, {
  message: 'Enter a four-digit year.',
})
const firstContactDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$|^$/)
  .refine((value) => !value || new Date(`${value}T00:00:00Z`) <= new Date(), {
    message: 'First contact date cannot be in the future.',
  })
const profileLinksSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    if (!value) {
      return true
    }
    return value
      .split(/\r?\n/)
      .filter(Boolean)
      .every((link) => {
        try {
          const url = new URL(link.trim())
          return url.protocol === 'http:' || url.protocol === 'https:'
        } catch {
          return false
        }
      })
  }, 'Enter complete http:// or https:// links, one per line.')

const streamDetailsSchema = z
  .object({
    oldTrinitianName: z.string().trim().max(200),
    trinityJoinedYear: yearSchema,
    trinityLeftYear: yearSchema,
    oldTrinitianAdmissionNumber: z.string().trim().max(100),
    obaMembershipNumber: z.string().trim().max(100),
    trinityHouse: z.string().trim().max(100),
    supportTuition: z.boolean(),
    supportBoarding: z.boolean(),
    supportBooks: z.boolean(),
    supportUniform: z.boolean(),
    supportOther: z.boolean(),
    supportOtherDetails: z.string().trim().max(300),
    circumstances: z.string().trim().max(3000),
    sports: z.string().trim().max(500),
    positionEvent: z.string().trim().max(500),
    competitionLevel: z.enum([
      '',
      'school',
      'district',
      'provincial',
      'national',
      'international',
    ]),
    bestResults: z.string().trim().max(3000),
    currentCoachName: z.string().trim().max(200),
    currentCoachContact: z.string().trim().max(300),
    profileLinks: profileLinksSchema,
    trinityRecruiterName: z.string().trim().max(200),
    firstRecruitmentContactDate: firstContactDateSchema,
    currentStep: z.enum(['guardian', 'stream', 'documents']).optional(),
  })
  .refine(
    (value) =>
      !value.trinityJoinedYear ||
      !value.trinityLeftYear ||
      Number(value.trinityJoinedYear) <= Number(value.trinityLeftYear),
    {
      message: 'The leaving year must be the same as or later than the joining year.',
      path: ['trinityLeftYear'],
    },
  )

function optionalValue(value: string): string | null {
  return value || null
}

function optionalYear(value: string): number | null {
  return value ? Number(value) : null
}

function formatDateValue(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const dateText = String(value)
  return /^\d{4}-\d{2}-\d{2}/.test(dateText) ? dateText.slice(0, 10) : ''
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
  const rows = await sql`
    SELECT
      a.id,
      a.stream,
      a.status,
      a.completion_percentage,
      d.old_trinitian_name,
      d.trinity_joined_year,
      d.trinity_left_year,
      d.old_trinitian_admission_number,
      d.oba_membership_number,
      d.trinity_house,
      d.support_tuition,
      d.support_boarding,
      d.support_books,
      d.support_uniform,
      d.support_other,
      d.support_other_details,
      d.circumstances,
      d.sports,
      d.position_event,
      d.competition_level,
      d.best_results,
      d.current_coach_name,
      d.current_coach_contact,
      d.profile_links,
      d.trinity_recruiter_name,
      d.first_recruitment_contact_date
    FROM applications AS a
    LEFT JOIN application_stream_details AS d ON d.application_id = a.id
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
  if (event.httpMethod === 'GET') {
    return jsonResponse(200, {
      application: {
        id: String(application.id),
        stream: String(application.stream),
        status: String(application.status),
        completionPercentage: Number(application.completion_percentage),
      },
      details: {
        oldTrinitianName: application.old_trinitian_name
          ? String(application.old_trinitian_name)
          : '',
        trinityJoinedYear: application.trinity_joined_year
          ? String(application.trinity_joined_year)
          : '',
        trinityLeftYear: application.trinity_left_year
          ? String(application.trinity_left_year)
          : '',
        oldTrinitianAdmissionNumber:
          application.old_trinitian_admission_number
            ? String(application.old_trinitian_admission_number)
            : '',
        obaMembershipNumber: application.oba_membership_number
          ? String(application.oba_membership_number)
          : '',
        trinityHouse: application.trinity_house
          ? String(application.trinity_house)
          : '',
        supportTuition: Boolean(application.support_tuition),
        supportBoarding: Boolean(application.support_boarding),
        supportBooks: Boolean(application.support_books),
        supportUniform: Boolean(application.support_uniform),
        supportOther: Boolean(application.support_other),
        supportOtherDetails: application.support_other_details
          ? String(application.support_other_details)
          : '',
        circumstances: application.circumstances
          ? String(application.circumstances)
          : '',
        sports: application.sports ? String(application.sports) : '',
        positionEvent: application.position_event
          ? String(application.position_event)
          : '',
        competitionLevel: application.competition_level
          ? String(application.competition_level)
          : '',
        bestResults: application.best_results
          ? String(application.best_results)
          : '',
        currentCoachName: application.current_coach_name
          ? String(application.current_coach_name)
          : '',
        currentCoachContact: application.current_coach_contact
          ? String(application.current_coach_contact)
          : '',
        profileLinks: application.profile_links
          ? String(application.profile_links)
          : '',
        trinityRecruiterName: application.trinity_recruiter_name
          ? String(application.trinity_recruiter_name)
          : '',
        firstRecruitmentContactDate:
          application.first_recruitment_contact_date
            ? formatDateValue(application.first_recruitment_contact_date)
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

  const input = streamDetailsSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_STREAM_DETAILS',
        message:
          input.error.issues[0]?.message ||
          'Review the stream details and try again.',
      },
    })
  }

  const details = input.data
  const streamAComplete = Boolean(
    details.oldTrinitianName &&
      details.trinityJoinedYear &&
      details.trinityLeftYear &&

      (details.supportTuition ||
        details.supportBoarding ||
        details.supportBooks ||
        details.supportUniform ||
        details.supportOther) &&
      (!details.supportOther || details.supportOtherDetails),
  )
  const streamBComplete = Boolean(
    details.sports &&
      details.positionEvent &&
      details.competitionLevel &&
      details.bestResults &&
      details.currentCoachName &&
      details.currentCoachContact &&

      details.firstRecruitmentContactDate,
  )
  const sectionComplete =
    application.stream === 'A' ? streamAComplete : streamBComplete

  const saved = await sql`
    WITH owned_application AS (
      SELECT id
      FROM applications
      WHERE id = ${applicationId.data}::uuid
        AND applicant_user_id = ${applicant.id}::uuid
        AND status = 'draft'
    ),
    saved_details AS (
      INSERT INTO application_stream_details (
        application_id,
        old_trinitian_name,
        trinity_joined_year,
        trinity_left_year,
        old_trinitian_admission_number,
        oba_membership_number,
        trinity_house,
        support_tuition,
        support_boarding,
        support_books,
        support_uniform,
        support_other,
        support_other_details,
        circumstances,
        sports,
        position_event,
        competition_level,
        best_results,
        current_coach_name,
        current_coach_contact,
        profile_links,
        trinity_recruiter_name,
        first_recruitment_contact_date
      )
      SELECT
        id,
        ${optionalValue(details.oldTrinitianName)},
        ${optionalYear(details.trinityJoinedYear)},
        ${optionalYear(details.trinityLeftYear)},
        ${optionalValue(details.oldTrinitianAdmissionNumber)},
        ${optionalValue(details.obaMembershipNumber)},
        ${optionalValue(details.trinityHouse)},
        ${details.supportTuition},
        ${details.supportBoarding},
        ${details.supportBooks},
        ${details.supportUniform},
        ${details.supportOther},
        ${optionalValue(details.supportOtherDetails)},
        ${optionalValue(details.circumstances)},
        ${optionalValue(details.sports)},
        ${optionalValue(details.positionEvent)},
        ${optionalValue(details.competitionLevel)},
        ${optionalValue(details.bestResults)},
        ${optionalValue(details.currentCoachName)},
        ${optionalValue(details.currentCoachContact)},
        ${optionalValue(details.profileLinks)},
        ${optionalValue(details.trinityRecruiterName)},
        ${optionalValue(details.firstRecruitmentContactDate)}::date
      FROM owned_application
      ON CONFLICT (application_id)
      DO UPDATE SET
        old_trinitian_name = EXCLUDED.old_trinitian_name,
        trinity_joined_year = EXCLUDED.trinity_joined_year,
        trinity_left_year = EXCLUDED.trinity_left_year,
        old_trinitian_admission_number =
          EXCLUDED.old_trinitian_admission_number,
        oba_membership_number = EXCLUDED.oba_membership_number,
        trinity_house = EXCLUDED.trinity_house,
        support_tuition = EXCLUDED.support_tuition,
        support_boarding = EXCLUDED.support_boarding,
        support_books = EXCLUDED.support_books,
        support_uniform = EXCLUDED.support_uniform,
        support_other = EXCLUDED.support_other,
        support_other_details = EXCLUDED.support_other_details,
        circumstances = EXCLUDED.circumstances,
        sports = EXCLUDED.sports,
        position_event = EXCLUDED.position_event,
        competition_level = EXCLUDED.competition_level,
        best_results = EXCLUDED.best_results,
        current_coach_name = EXCLUDED.current_coach_name,
        current_coach_contact = EXCLUDED.current_coach_contact,
        profile_links = EXCLUDED.profile_links,
        trinity_recruiter_name = EXCLUDED.trinity_recruiter_name,
        first_recruitment_contact_date =
          EXCLUDED.first_recruitment_contact_date,
        updated_at = NOW()
      RETURNING application_id
    )
    UPDATE applications AS a
    SET
      current_step = ${details.currentStep || 'stream'},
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
        + CASE WHEN EXISTS (
          SELECT 1
          FROM application_guardians AS g
          WHERE g.application_id = a.id
            AND g.full_name IS NOT NULL
            AND g.relationship IS NOT NULL
            AND g.identity_document_type IS NOT NULL
            AND g.identity_document_number IS NOT NULL
            AND g.address IS NOT NULL
            AND g.mobile_number IS NOT NULL
            AND g.email IS NOT NULL
        ) THEN 17 ELSE 0 END
        + ${sectionComplete ? 17 : 0}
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
    WHERE a.id IN (SELECT application_id FROM saved_details)
    RETURNING a.id, a.completion_percentage, a.updated_at
  `

  if (!saved[0]) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  return jsonResponse(200, {
    message: 'Stream details saved.',
    completionPercentage: Number(saved[0].completion_percentage),
    updatedAt: String(saved[0].updated_at),
  })
}

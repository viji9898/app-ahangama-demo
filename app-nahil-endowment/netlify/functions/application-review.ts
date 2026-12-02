import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getAuthenticatedApplicant } from './_shared/applicant-auth.js'
import { getApplicationId } from './_shared/application-request.js'
import { getSessionConfig } from './_shared/config.js'
import { createDatabase } from './_shared/database.js'
import { requirementsForStream } from './_shared/document-requirements.js'
import {
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const applicationIdSchema = z.string().uuid()
const siblingsSchema = z.object({
  revision: z.number().int().positive(),
  siblings: z
    .array(
      z.object({
        fullName: z.string().trim().max(200),
        school: z.string().trim().max(200),
        hasOtherNwefApplication: z.enum(['', 'yes', 'no']),
      }),
    )
    .max(10),
})

function formatDateValue(value: unknown): string {
  if (!value) {
    return ''
  }
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  return String(value).slice(0, 10)
}

function optionalText(value: unknown): string {
  return value ? String(value) : ''
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'PUT') {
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
  const applications = await sql`
    SELECT
      a.id,
      a.stream,
      a.status,
      a.completion_percentage,
      a.application_number,
      a.siblings_revision,
      i.name AS intake_name,
      i.year AS intake_year,
      c.full_name AS child_full_name,
      c.date_of_birth AS child_date_of_birth,
      c.current_school,
      c.current_grade,
      c.trinity_grade,
      c.trinity_admission_number AS child_admission_number,
      c.attendance_type,
      g.full_name AS guardian_full_name,
      g.relationship,
      g.identity_document_type,
      g.identity_document_number,
      g.address,
      g.mobile_number,
      g.email AS guardian_email,
      g.occupation,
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
    JOIN intakes AS i ON i.id = a.intake_id
    LEFT JOIN application_children AS c ON c.application_id = a.id
    LEFT JOIN application_guardians AS g ON g.application_id = a.id
    LEFT JOIN application_stream_details AS d ON d.application_id = a.id
    WHERE a.id = ${applicationId.data}::uuid
      AND a.applicant_user_id = ${applicant.id}::uuid
    LIMIT 1
  `
  const application = applications[0]
  if (!application) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  if (event.httpMethod === 'PUT') {
    if (application.status !== 'draft') {
      return jsonResponse(409, {
        error: {
          code: 'APPLICATION_NOT_EDITABLE',
          message: 'Sibling details cannot be changed after submission.',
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

    const input = siblingsSchema.safeParse(parsedBody)
    if (!input.success) {
      return jsonResponse(400, {
        error: {
          code: 'INVALID_SIBLING_DETAILS',
          message:
            input.error.issues[0]?.message ||
            'Review the sibling details and try again.',
        },
      })
    }

    const siblingRows = input.data.siblings.map((sibling, position) => ({
      full_name: sibling.fullName || null,
      school: sibling.school || null,
      has_other_nwef_application:
        sibling.hasOtherNwefApplication === ''
          ? null
          : sibling.hasOtherNwefApplication === 'yes',
      position,
    }))

    const savedSiblings = await sql`
      WITH claimed_application AS (
        UPDATE applications
        SET
          current_step = 'review',
          siblings_revision = ${input.data.revision},
          updated_at = NOW()
        WHERE id = ${applicationId.data}::uuid
          AND applicant_user_id = ${applicant.id}::uuid
          AND status = 'draft'
          AND siblings_revision < ${input.data.revision}
        RETURNING id
      ),
      deleted_siblings AS (
        DELETE FROM application_siblings
        WHERE application_id IN (SELECT id FROM claimed_application)
      ),
      inserted_siblings AS (
        INSERT INTO application_siblings (
          application_id,
          full_name,
          school,
          has_other_nwef_application,
          position
        )
        SELECT
          claimed_application.id,
          sibling.full_name,
          sibling.school,
          sibling.has_other_nwef_application,
          sibling.position
        FROM claimed_application
        CROSS JOIN jsonb_to_recordset(${JSON.stringify(siblingRows)}::jsonb) AS sibling(
          full_name TEXT,
          school TEXT,
          has_other_nwef_application BOOLEAN,
          position INTEGER
        )
        RETURNING
          id,
          full_name,
          school,
          has_other_nwef_application,
          position
      )
      SELECT
        EXISTS(SELECT 1 FROM claimed_application) AS applied,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', id,
                'full_name', full_name,
                'school', school,
                'has_other_nwef_application',
                  has_other_nwef_application,
                'position', position
              )
              ORDER BY position
            )
            FROM inserted_siblings
          ),
          '[]'::jsonb
        ) AS siblings
    `

    if (!savedSiblings[0]?.applied) {
      return jsonResponse(409, {
        error: {
          code: 'STALE_SIBLING_DETAILS',
          message:
            'Newer sibling details were already saved. Reload the application before trying again.',
        },
      })
    }

    const savedSiblingRows = savedSiblings[0].siblings as Array<{
      id: string
      full_name: string | null
      school: string | null
      has_other_nwef_application: boolean | null
    }>
    return jsonResponse(200, {
      message: 'Sibling details saved.',
      revision: input.data.revision,
      siblings: savedSiblingRows.map((sibling) => ({
        id: String(sibling.id),
        fullName: optionalText(sibling.full_name),
        school: optionalText(sibling.school),
        hasOtherNwefApplication:
          sibling.has_other_nwef_application === null
            ? ''
            : sibling.has_other_nwef_application
              ? 'yes'
              : 'no',
      })),
    })
  }

  const stream = String(application.stream) as 'A' | 'B'
  const [siblings, documents] = await Promise.all([
    sql`
      SELECT id, full_name, school, has_other_nwef_application
      FROM application_siblings
      WHERE application_id = ${applicationId.data}::uuid
      ORDER BY position, created_at
    `,
    sql`
      SELECT
        document_type,
        original_filename,
        size_bytes,
        status,
        scan_status
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
    `,
  ])

  const documentRows = new Map(
    documents.map((document) => [
      String(document.document_type),
      document,
    ]),
  )
  const documentRequirements = requirementsForStream(stream).map(
    (requirement) => {
      const document = documentRows.get(requirement.type)
      return {
        type: requirement.type,
        label: requirement.label,
        filename: document ? String(document.original_filename) : null,
        sizeBytes: document ? Number(document.size_bytes) : null,
        status: document ? String(document.status) : 'missing',
        scanStatus: document ? String(document.scan_status) : null,
      }
    },
  )

  const childComplete = Boolean(
    application.child_full_name &&
      application.child_date_of_birth &&
      application.current_school &&
      application.current_grade &&
      application.trinity_grade &&
      application.attendance_type,
  )
  const guardianComplete = Boolean(
    application.guardian_full_name &&
      application.relationship &&
      application.identity_document_type &&
      application.identity_document_number &&
      application.address &&
      application.mobile_number &&
      application.guardian_email,
  )
  const streamAComplete = Boolean(
    application.old_trinitian_name &&
      application.trinity_joined_year &&
      application.trinity_left_year &&

      (application.support_tuition ||
        application.support_boarding ||
        application.support_books ||
        application.support_uniform ||
        (application.support_other &&
          application.support_other_details)),
  )
  const streamBComplete = Boolean(
    application.sports &&
      application.position_event &&
      application.competition_level &&
      application.best_results &&
      application.current_coach_name &&
      application.current_coach_contact &&

      application.first_recruitment_contact_date,
  )
  const siblingsComplete = siblings.every(
    (sibling) =>
      sibling.full_name &&
      sibling.school &&
      sibling.has_other_nwef_application !== null,
  )
  const documentsUploaded = documentRequirements.every(
    (document) => document.status === 'uploaded',
  )
  const documentsClean = documentRequirements.every(
    (document) => document.scanStatus === 'clean',
  )

  const supportRequested = [
    application.support_tuition ? 'Tuition' : null,
    application.support_boarding ? 'Boarding' : null,
    application.support_books ? 'Books' : null,
    application.support_uniform ? 'Uniform' : null,
    application.support_other
      ? `Other: ${optionalText(application.support_other_details)}`
      : null,
  ].filter(Boolean)

  return jsonResponse(200, {
    application: {
      id: String(application.id),
      stream,
      status: String(application.status),
      completionPercentage: Number(application.completion_percentage),
      applicationNumber: application.application_number
        ? String(application.application_number)
        : null,
      siblingsRevision: Number(application.siblings_revision),
      intake: {
        name: String(application.intake_name),
        year: Number(application.intake_year),
      },
    },
    child: {
      fullName: optionalText(application.child_full_name),
      dateOfBirth: formatDateValue(application.child_date_of_birth),
      currentSchool: optionalText(application.current_school),
      currentGrade: optionalText(application.current_grade),
      trinityGrade: optionalText(application.trinity_grade),
      trinityAdmissionNumber: optionalText(
        application.child_admission_number,
      ),
      attendanceType: optionalText(application.attendance_type),
    },
    guardian: {
      fullName: optionalText(application.guardian_full_name),
      relationship: optionalText(application.relationship),
      identityDocumentType: optionalText(
        application.identity_document_type,
      ),
      identityDocumentNumber: optionalText(
        application.identity_document_number,
      ),
      address: optionalText(application.address),
      mobileNumber: optionalText(application.mobile_number),
      email: optionalText(application.guardian_email),
      occupation: optionalText(application.occupation),
    },
    siblings: siblings.map((sibling) => ({
      id: String(sibling.id),
      fullName: optionalText(sibling.full_name),
      school: optionalText(sibling.school),
      hasOtherNwefApplication:
        sibling.has_other_nwef_application === null
          ? ''
          : sibling.has_other_nwef_application
            ? 'yes'
            : 'no',
    })),
    streamDetails:
      stream === 'A'
        ? {
            oldTrinitianName: optionalText(
              application.old_trinitian_name,
            ),
            trinityJoinedYear: optionalText(
              application.trinity_joined_year,
            ),
            trinityLeftYear: optionalText(application.trinity_left_year),
            admissionNumber: optionalText(
              application.old_trinitian_admission_number,
            ),
            obaMembershipNumber: optionalText(
              application.oba_membership_number,
            ),
            house: optionalText(application.trinity_house),
            supportRequested,
            circumstances: optionalText(application.circumstances),
          }
        : {
            sports: optionalText(application.sports),
            positionEvent: optionalText(application.position_event),
            competitionLevel: optionalText(
              application.competition_level,
            ),
            bestResults: optionalText(application.best_results),
            currentCoachName: optionalText(
              application.current_coach_name,
            ),
            currentCoachContact: optionalText(
              application.current_coach_contact,
            ),
            profileLinks: optionalText(application.profile_links),
            trinityRecruiterName: optionalText(
              application.trinity_recruiter_name,
            ),
            firstRecruitmentContactDate: formatDateValue(
              application.first_recruitment_contact_date,
            ),
          },
    documents: documentRequirements,
    readiness: {
      childComplete,
      guardianComplete,
      siblingsComplete,
      streamComplete: stream === 'A' ? streamAComplete : streamBComplete,
      documentsUploaded,
      documentsClean,
      readyForDeclaration:
        childComplete &&
        guardianComplete &&
        siblingsComplete &&
        (stream === 'A' ? streamAComplete : streamBComplete) &&
        documentsUploaded &&
        documentsClean,
    },
  })
}

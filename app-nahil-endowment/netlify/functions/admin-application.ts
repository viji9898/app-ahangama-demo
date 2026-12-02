import type { Handler } from '@netlify/functions'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { z } from 'zod'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { getAdminApplicationId } from './_shared/admin-application-request.js'
import { recordAdminAuditEvent } from './_shared/admin-audit.js'
import { attachmentContentDisposition } from './_shared/content-disposition.js'
import {
  getAdminAuthConfig,
  getStorageConfig,
} from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  DOCUMENT_TYPES,
} from './_shared/document-requirements.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'
import { createStorageClient } from './_shared/storage.js'

const applicationIdSchema = z.string().uuid()
const downloadSchema = z.object({
  action: z.literal('create-download'),
  documentType: z.enum(DOCUMENT_TYPES),
})

function value(input: unknown): string {
  return input ? String(input) : ''
}

function dateValue(input: unknown): string {
  if (!input) {
    return ''
  }
  if (input instanceof Date) {
    const year = input.getFullYear()
    const month = String(input.getMonth() + 1).padStart(2, '0')
    const day = String(input.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  return String(input).slice(0, 10)
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const admin = await getAuthenticatedAdmin(event)
  if (!admin) {
    return jsonResponse(401, {
      error: {
        code: 'ADMIN_AUTHENTICATION_REQUIRED',
        message: 'Sign in to access the administrator portal.',
      },
    })
  }

  const applicationId = applicationIdSchema.safeParse(
    getAdminApplicationId(event),
  )
  if (!applicationId.success) {
    return jsonResponse(404, {
      error: {
        code: 'APPLICATION_NOT_FOUND',
        message: 'The application could not be found.',
      },
    })
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const applications = await sql`
    SELECT
      application.id,
      application.application_number,
      application.stream,
      application.status,
      application.submitted_at,
      application.completion_percentage,
      intake.name AS intake_name,
      intake.year AS intake_year,
      child.full_name AS child_full_name,
      child.date_of_birth,
      child.current_school,
      child.current_grade,
      child.trinity_grade,
      child.trinity_admission_number,
      child.attendance_type,
      guardian.full_name AS guardian_full_name,
      guardian.relationship,
      guardian.identity_document_type,
      guardian.identity_document_number,
      guardian.address,
      guardian.mobile_number,
      guardian.email AS guardian_email,
      guardian.occupation,
      stream.old_trinitian_name,
      stream.trinity_joined_year,
      stream.trinity_left_year,
      stream.old_trinitian_admission_number,
      stream.oba_membership_number,
      stream.trinity_house,
      stream.support_tuition,
      stream.support_boarding,
      stream.support_books,
      stream.support_uniform,
      stream.support_other,
      stream.support_other_details,
      stream.circumstances,
      stream.sports,
      stream.position_event,
      stream.competition_level,
      stream.best_results,
      stream.current_coach_name,
      stream.current_coach_contact,
      stream.profile_links,
      stream.trinity_recruiter_name,
      stream.first_recruitment_contact_date,
      declaration.signer_name,
      declaration.declaration_version,
      declaration.accepted_at
    FROM applications AS application
    JOIN intakes AS intake ON intake.id = application.intake_id
    LEFT JOIN application_children AS child
      ON child.application_id = application.id
    LEFT JOIN application_guardians AS guardian
      ON guardian.application_id = application.id
    LEFT JOIN application_stream_details AS stream
      ON stream.application_id = application.id
    LEFT JOIN application_declarations AS declaration
      ON declaration.application_id = application.id
    WHERE application.id = ${applicationId.data}::uuid
      AND application.status <> 'draft'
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

  const clientAddressHash = hashClientAddress(
    config.authSecret,
    getClientAddress(event),
  )

  if (event.httpMethod === 'POST') {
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
    const input = downloadSchema.safeParse(parsedBody)
    if (!input.success) {
      return jsonResponse(400, {
        error: {
          code: 'INVALID_DOCUMENT_REQUEST',
          message: 'Choose a valid supporting document.',
        },
      })
    }

    const documents = await sql`
      SELECT object_key, original_filename, scan_status, status
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
        AND document_type = ${input.data.documentType}
      LIMIT 1
    `
    const document = documents[0]
    if (
      !document ||
      document.status !== 'uploaded' ||
      document.scan_status !== 'clean'
    ) {
      return jsonResponse(409, {
        error: {
          code: 'DOCUMENT_NOT_AVAILABLE',
          message: 'This document is not available for secure viewing.',
        },
      })
    }

    const storageConfig = getStorageConfig()
    const storage = createStorageClient(storageConfig)
    const downloadUrl = await getSignedUrl(
      storage,
      new GetObjectCommand({
        Bucket: storageConfig.bucket,
        Key: String(document.object_key),
        ResponseContentDisposition: attachmentContentDisposition(
          String(document.original_filename),
        ),
      }),
      { expiresIn: 5 * 60 },
    )
    await recordAdminAuditEvent(sql, {
      adminUserId: admin.id,
      action: 'admin.document.downloaded',
      targetType: 'application',
      targetId: applicationId.data,
      clientAddressHash,
      metadata: { documentType: input.data.documentType },
    })
    return jsonResponse(200, { downloadUrl, expiresInSeconds: 300 })
  }

  const [siblings, documents] = await Promise.all([
    sql`
      SELECT full_name, school, has_other_nwef_application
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
        scan_status,
        uploaded_at
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
      ORDER BY created_at
    `,
  ])

  await recordAdminAuditEvent(sql, {
    adminUserId: admin.id,
    action: 'admin.application.viewed',
    targetType: 'application',
    targetId: applicationId.data,
    clientAddressHash,
  })

  return jsonResponse(200, {
    application: {
      id: String(application.id),
      applicationNumber: value(application.application_number),
      stream: String(application.stream),
      status: String(application.status),
      submittedAt: value(application.submitted_at),
      completionPercentage: Number(application.completion_percentage),
      intake: {
        name: String(application.intake_name),
        year: Number(application.intake_year),
      },
    },
    child: {
      fullName: value(application.child_full_name),
      dateOfBirth: dateValue(application.date_of_birth),
      currentSchool: value(application.current_school),
      currentGrade: value(application.current_grade),
      trinityGrade: value(application.trinity_grade),
      trinityAdmissionNumber: value(
        application.trinity_admission_number,
      ),
      attendanceType: value(application.attendance_type),
    },
    guardian: {
      fullName: value(application.guardian_full_name),
      relationship: value(application.relationship),
      identityDocumentType: value(
        application.identity_document_type,
      ),
      identityDocumentNumber: value(
        application.identity_document_number,
      ),
      address: value(application.address),
      mobileNumber: value(application.mobile_number),
      email: value(application.guardian_email),
      occupation: value(application.occupation),
    },
    siblings: siblings.map((sibling) => ({
      fullName: value(sibling.full_name),
      school: value(sibling.school),
      hasOtherNwefApplication: Boolean(
        sibling.has_other_nwef_application,
      ),
    })),
    streamDetails: {
      oldTrinitianName: value(application.old_trinitian_name),
      trinityJoinedYear: value(application.trinity_joined_year),
      trinityLeftYear: value(application.trinity_left_year),
      oldTrinitianAdmissionNumber: value(
        application.old_trinitian_admission_number,
      ),
      obaMembershipNumber: value(application.oba_membership_number),
      trinityHouse: value(application.trinity_house),
      supportTuition: Boolean(application.support_tuition),
      supportBoarding: Boolean(application.support_boarding),
      supportBooks: Boolean(application.support_books),
      supportUniform: Boolean(application.support_uniform),
      supportOther: Boolean(application.support_other),
      supportOtherDetails: value(application.support_other_details),
      circumstances: value(application.circumstances),
      sports: value(application.sports),
      positionEvent: value(application.position_event),
      competitionLevel: value(application.competition_level),
      bestResults: value(application.best_results),
      currentCoachName: value(application.current_coach_name),
      currentCoachContact: value(application.current_coach_contact),
      profileLinks: value(application.profile_links),
      trinityRecruiterName: value(
        application.trinity_recruiter_name,
      ),
      firstRecruitmentContactDate: dateValue(
        application.first_recruitment_contact_date,
      ),
    },
    documents: documents.map((document) => ({
      type: String(document.document_type),
      filename: String(document.original_filename),
      sizeBytes: Number(document.size_bytes),
      status: String(document.status),
      scanStatus: String(document.scan_status),
      uploadedAt: document.uploaded_at
        ? String(document.uploaded_at)
        : null,
    })),
    declaration: application.signer_name
      ? {
          signerName: String(application.signer_name),
          version: String(application.declaration_version),
          acceptedAt: String(application.accepted_at),
        }
      : null,
  })
}

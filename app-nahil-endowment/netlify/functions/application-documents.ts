import {
  GetObjectCommand,
  GetObjectTaggingCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3'
import type { Handler } from '@netlify/functions'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { z } from 'zod'
import { getAuthenticatedApplicant } from './_shared/applicant-auth.js'
import { getApplicationId } from './_shared/application-request.js'
import {
  getSessionConfig,
  getStorageConfig,
} from './_shared/config.js'
import { createDatabase } from './_shared/database.js'
import {
  ALLOWED_DOCUMENT_CONTENT_TYPES,
  DOCUMENT_TYPES,
  MAX_DOCUMENT_FILE_SIZE,
  requirementsForStream,
} from './_shared/document-requirements.js'
import type { DocumentRequirement } from './_shared/document-requirements.js'
import {
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'
import { createStorageClient } from './_shared/storage.js'
import { attachmentContentDisposition } from './_shared/content-disposition.js'

const UPLOAD_URL_SECONDS = 10 * 60
const DOWNLOAD_URL_SECONDS = 5 * 60

const applicationIdSchema = z.string().uuid()
const documentTypeSchema = z.enum(DOCUMENT_TYPES)
const requestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('set-current-step'),
    currentStep: z.enum(['stream', 'review']),
  }),
  z.object({
    action: z.literal('refresh-scans'),
  }),
  z.object({
    action: z.literal('prepare-upload'),
    documentType: documentTypeSchema,
    filename: z.string().trim().min(1).max(255),
    contentType: z.enum(ALLOWED_DOCUMENT_CONTENT_TYPES),
    sizeBytes: z.number().int().positive().max(MAX_DOCUMENT_FILE_SIZE),
  }),
  z.object({
    action: z.literal('complete-upload'),
    documentType: documentTypeSchema,
  }),
  z.object({
    action: z.literal('create-download'),
    documentType: documentTypeSchema,
  }),
])

function safeFilename(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() || ''
  return [...basename]
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
}

function serializeDocuments(
  requirements: DocumentRequirement[],
  rows: Record<string, unknown>[],
) {
  const documents = new Map(
    rows.map((row) => [String(row.document_type), row]),
  )

  return requirements.map((requirement) => {
    const document = documents.get(requirement.type)
    return {
      ...requirement,
      file: document
        ? {
            filename: String(document.original_filename),
            contentType: String(document.content_type),
            sizeBytes: Number(document.size_bytes),
            status: String(document.status),
            scanStatus: String(document.scan_status),
            scanResult: document.scan_result
              ? String(document.scan_result)
              : null,
            scanCheckedAt: document.scan_checked_at
              ? String(document.scan_checked_at)
              : null,
            uploadedAt: document.uploaded_at
              ? String(document.uploaded_at)
              : null,
          }
        : null,
    }
  })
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

  const { databaseUrl } = getSessionConfig()
  const sql = createDatabase(databaseUrl)
  const applications = await sql`
    SELECT id, stream, status, completion_percentage
    FROM applications
    WHERE id = ${applicationId.data}::uuid
      AND applicant_user_id = ${applicant.id}::uuid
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

  const stream = String(application.stream) as 'A' | 'B'
  const requirements = requirementsForStream(stream)
  const allowedTypes = new Set(requirements.map(({ type }) => type))

  if (event.httpMethod === 'GET') {
    const rows = await sql`
      SELECT
        document_type,
        original_filename,
        content_type,
        size_bytes,
        status,
        scan_status,
        scan_result,
        scan_checked_at,
        uploaded_at
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
      ORDER BY created_at
    `

    return jsonResponse(200, {
      application: {
        id: String(application.id),
        stream,
        status: String(application.status),
        completionPercentage: Number(application.completion_percentage),
      },
      requirements: serializeDocuments(requirements, rows),
      limits: {
        maxFileSize: MAX_DOCUMENT_FILE_SIZE,
        contentTypes: ALLOWED_DOCUMENT_CONTENT_TYPES,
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

  const input = requestSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_DOCUMENT_REQUEST',
        message:
          input.error.issues[0]?.message ||
          'Review the document details and try again.',
      },
    })
  }

  if (input.data.action === 'set-current-step') {
    await sql`
      UPDATE applications
      SET current_step = ${input.data.currentStep}, updated_at = NOW()
      WHERE id = ${applicationId.data}::uuid
        AND applicant_user_id = ${applicant.id}::uuid
        AND status = 'draft'
    `
    return jsonResponse(200, { message: 'Application step updated.' })
  }

  if (
    'documentType' in input.data &&
    !allowedTypes.has(input.data.documentType)
  ) {
    return jsonResponse(400, {
      error: {
        code: 'DOCUMENT_NOT_REQUIRED',
        message: 'This document is not required for the selected stream.',
      },
    })
  }

  if (
    (input.data.action === 'prepare-upload' ||
      input.data.action === 'complete-upload') &&
    application.status !== 'draft'
  ) {
    return jsonResponse(409, {
      error: {
        code: 'APPLICATION_NOT_EDITABLE',
        message: 'Documents cannot be changed after submission.',
      },
    })
  }

  const storageConfig = getStorageConfig()
  const storage = createStorageClient(storageConfig)

  if (input.data.action === 'refresh-scans') {
    const pendingDocuments = await sql`
      SELECT document_type, object_key
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
        AND status = 'uploaded'
        AND scan_status = 'pending'
    `

    try {
      await Promise.all(
        pendingDocuments.map(async (document) => {
          const tags = await storage.send(
            new GetObjectTaggingCommand({
              Bucket: storageConfig.bucket,
              Key: String(document.object_key),
            }),
          )
          const result = tags.TagSet?.find(
            (tag) => tag.Key === 'GuardDutyMalwareScanStatus',
          )?.Value
          const scanStatus =
            result === 'NO_THREATS_FOUND'
              ? 'clean'
              : result === 'THREATS_FOUND'
                ? 'infected'
                : result === 'UNSUPPORTED' ||
                    result === 'ACCESS_DENIED' ||
                    result === 'FAILED'
                  ? 'error'
                  : 'pending'

          await sql`
            UPDATE application_documents
            SET
              scan_status = ${scanStatus},
              scan_result = ${result || null},
              scan_checked_at = NOW(),
              updated_at = NOW()
            WHERE application_id = ${applicationId.data}::uuid
              AND document_type = ${String(document.document_type)}
          `
        }),
      )
    } catch (error) {
      console.error('Failed to refresh GuardDuty document scan results.', error)
      return jsonResponse(502, {
        error: {
          code: 'SCAN_STATUS_UNAVAILABLE',
          message:
            'Document security scan results are temporarily unavailable. Please try again shortly.',
        },
      })
    }

    const refreshedDocuments = await sql`
      SELECT
        document_type,
        original_filename,
        content_type,
        size_bytes,
        status,
        scan_status,
        scan_result,
        scan_checked_at,
        uploaded_at
      FROM application_documents
      WHERE application_id = ${applicationId.data}::uuid
      ORDER BY created_at
    `

    return jsonResponse(200, {
      requirements: serializeDocuments(requirements, refreshedDocuments),
    })
  }

  const objectKey = `applications/${applicationId.data}/documents/${input.data.documentType}`

  if (input.data.action === 'prepare-upload') {
    const filename = safeFilename(input.data.filename)
    if (!filename) {
      return jsonResponse(400, {
        error: {
          code: 'INVALID_FILENAME',
          message: 'Choose a file with a valid filename.',
        },
      })
    }

    await sql`
      INSERT INTO application_documents (
        application_id,
        document_type,
        original_filename,
        object_key,
        content_type,
        size_bytes,
        status,
        scan_status,
        uploaded_at
      )
      VALUES (
        ${applicationId.data}::uuid,
        ${input.data.documentType},
        ${filename},
        ${objectKey},
        ${input.data.contentType},
        ${input.data.sizeBytes},
        'pending',
        'pending',
        NULL
      )
      ON CONFLICT (application_id, document_type)
      DO UPDATE SET
        original_filename = EXCLUDED.original_filename,
        object_key = EXCLUDED.object_key,
        content_type = EXCLUDED.content_type,
        size_bytes = EXCLUDED.size_bytes,
        status = 'pending',
        scan_status = 'pending',
        scan_result = NULL,
        scan_checked_at = NULL,
        uploaded_at = NULL,
        updated_at = NOW()
    `
    await sql`
      UPDATE applications
      SET
        current_step = 'documents',
        completion_percentage = LEAST(completion_percentage, 51),
        updated_at = NOW()
      WHERE id = ${applicationId.data}::uuid
        AND applicant_user_id = ${applicant.id}::uuid
        AND status = 'draft'
    `

    const uploadUrl = await getSignedUrl(
      storage,
      new PutObjectCommand({
        Bucket: storageConfig.bucket,
        Key: objectKey,
        ContentType: input.data.contentType,
        ServerSideEncryption: 'AES256',
      }),
      { expiresIn: UPLOAD_URL_SECONDS },
    )

    return jsonResponse(200, {
      uploadUrl,
      headers: {
        'Content-Type': input.data.contentType,
        'x-amz-server-side-encryption': 'AES256',
      },
      expiresIn: UPLOAD_URL_SECONDS,
    })
  }

  const documents = await sql`
    SELECT
      object_key,
      original_filename,
      content_type,
      size_bytes,
      status,
      scan_status
    FROM application_documents
    WHERE application_id = ${applicationId.data}::uuid
      AND document_type = ${input.data.documentType}
    LIMIT 1
  `
  const document = documents[0]
  if (!document) {
    return jsonResponse(404, {
      error: {
        code: 'DOCUMENT_NOT_FOUND',
        message: 'The document could not be found.',
      },
    })
  }

  if (input.data.action === 'create-download') {
    if (document.status !== 'uploaded') {
      return jsonResponse(409, {
        error: {
          code: 'DOCUMENT_NOT_READY',
          message: 'The document has not finished uploading.',
        },
      })
    }
    if (document.scan_status !== 'clean') {
      return jsonResponse(409, {
        error: {
          code:
            document.scan_status === 'infected'
              ? 'DOCUMENT_UNSAFE'
              : 'DOCUMENT_SCAN_PENDING',
          message:
            document.scan_status === 'infected'
              ? 'This document failed its security scan and must be replaced.'
              : 'This document cannot be downloaded until its security scan passes.',
        },
      })
    }

    const downloadUrl = await getSignedUrl(
      storage,
      new GetObjectCommand({
        Bucket: storageConfig.bucket,
        Key: String(document.object_key),
        ResponseContentDisposition: attachmentContentDisposition(
          String(document.original_filename),
        ),
      }),
      { expiresIn: DOWNLOAD_URL_SECONDS },
    )

    return jsonResponse(200, {
      downloadUrl,
      expiresIn: DOWNLOAD_URL_SECONDS,
    })
  }

  let storedObject
  try {
    storedObject = await storage.send(
      new HeadObjectCommand({
        Bucket: storageConfig.bucket,
        Key: String(document.object_key),
      }),
    )
  } catch {
    return jsonResponse(409, {
      error: {
        code: 'UPLOAD_NOT_FOUND',
        message: 'The upload could not be verified. Please upload the file again.',
      },
    })
  }

  if (
    storedObject.ContentLength !== Number(document.size_bytes) ||
    storedObject.ContentType !== String(document.content_type) ||
    storedObject.ServerSideEncryption !== 'AES256'
  ) {
    return jsonResponse(422, {
      error: {
        code: 'UPLOAD_MISMATCH',
        message:
          'The stored file does not match the selected file. Please upload it again.',
      },
    })
  }

  const completed = await sql`
    WITH uploaded_document AS (
      UPDATE application_documents
      SET
        status = 'uploaded',
        scan_status = 'pending',
        scan_result = NULL,
        scan_checked_at = NULL,
        uploaded_at = NOW(),
        updated_at = NOW()
      WHERE application_id = ${applicationId.data}::uuid
        AND document_type = ${input.data.documentType}
      RETURNING application_id
    )
    UPDATE applications AS a
    SET
      current_step = 'documents',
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
            AND (
              required_document.status = 'uploaded'
              OR required_document.document_type = ${input.data.documentType}
            )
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
    WHERE a.id IN (SELECT application_id FROM uploaded_document)
    RETURNING a.completion_percentage
  `

  return jsonResponse(200, {
    message: 'Document upload verified.',
    completionPercentage: Number(completed[0]?.completion_percentage || 0),
  })
}

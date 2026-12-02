import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getAuthenticatedAdmin } from './_shared/admin-auth.js'
import { recordAdminAuditEvent } from './_shared/admin-audit.js'
import { getAdminAuthConfig } from './_shared/config.js'
import { hashClientAddress } from './_shared/crypto.js'
import { createDatabase } from './_shared/database.js'
import {
  getClientAddress,
  jsonResponse,
  methodNotAllowed,
} from './_shared/http.js'

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  stream: z.enum(['A', 'B']).optional(),
  search: z.string().trim().max(100).optional(),
})

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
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

  const query = querySchema.safeParse({
    page: event.queryStringParameters?.page || '1',
    stream: event.queryStringParameters?.stream || undefined,
    search: event.queryStringParameters?.search || undefined,
  })
  if (!query.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_APPLICATION_FILTERS',
        message: 'Review the application filters and try again.',
      },
    })
  }

  const config = getAdminAuthConfig()
  const sql = createDatabase(config.databaseUrl)
  const pageSize = 20
  const offset = (query.data.page - 1) * pageSize
  const stream = query.data.stream || null
  const search = query.data.search
    ? `%${query.data.search.replaceAll('%', '\\%').replaceAll('_', '\\_')}%`
    : null
  const rows = await sql`
    SELECT
      application.id,
      application.application_number,
      application.stream,
      application.status,
      application.submitted_at,
      child.full_name AS child_name,
      guardian.full_name AS guardian_name,
      intake.name AS intake_name,
      intake.year AS intake_year,
      COUNT(*) OVER()::int AS total_count
    FROM applications AS application
    JOIN intakes AS intake ON intake.id = application.intake_id
    LEFT JOIN application_children AS child
      ON child.application_id = application.id
    LEFT JOIN application_guardians AS guardian
      ON guardian.application_id = application.id
    WHERE application.status <> 'draft'
      AND (${stream}::text IS NULL OR application.stream = ${stream})
      AND (
        ${search}::text IS NULL
        OR application.application_number ILIKE ${search} ESCAPE '\\'
        OR child.full_name ILIKE ${search} ESCAPE '\\'
        OR guardian.full_name ILIKE ${search} ESCAPE '\\'
      )
    ORDER BY application.submitted_at DESC, application.created_at DESC
    LIMIT ${pageSize}
    OFFSET ${offset}
  `

  await recordAdminAuditEvent(sql, {
    adminUserId: admin.id,
    action: 'admin.applications.listed',
    targetType: 'application',
    clientAddressHash: hashClientAddress(
      config.authSecret,
      getClientAddress(event),
    ),
    metadata: {
      page: query.data.page,
      stream,
      hasSearch: Boolean(search),
    },
  })

  return jsonResponse(200, {
    applications: rows.map((application) => ({
      id: String(application.id),
      applicationNumber: String(application.application_number),
      stream: String(application.stream),
      status: String(application.status),
      submittedAt: String(application.submitted_at),
      childName: application.child_name
        ? String(application.child_name)
        : 'Name not provided',
      guardianName: application.guardian_name
        ? String(application.guardian_name)
        : 'Name not provided',
      intake: {
        name: String(application.intake_name),
        year: Number(application.intake_year),
      },
    })),
    pagination: {
      page: query.data.page,
      pageSize,
      total: Number(rows[0]?.total_count || 0),
    },
  })
}

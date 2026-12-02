import type { Handler } from '@netlify/functions'
import { z } from 'zod'
import { getAuthenticatedApplicant } from './_shared/applicant-auth.js'
import { getSessionConfig } from './_shared/config.js'
import { createDatabase } from './_shared/database.js'
import {
  jsonResponse,
  methodNotAllowed,
  parseJsonBody,
} from './_shared/http.js'

const createApplicationSchema = z.object({
  stream: z.enum(['A', 'B']),
})

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return methodNotAllowed()
  }

  const applicant = await getAuthenticatedApplicant(event)
  if (!applicant) {
    return jsonResponse(401, {
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Sign in to access your applications.',
      },
    })
  }

  const { databaseUrl } = getSessionConfig()
  const sql = createDatabase(databaseUrl)

  if (event.httpMethod === 'GET') {
    const applications = await sql`
      SELECT
        a.id,
        a.stream,
        a.status,
        a.current_step,
        a.completion_percentage,
        a.application_number,
        a.created_at,
        a.updated_at,
        i.name AS intake_name,
        i.year AS intake_year,
        c.full_name AS child_name
      FROM applications AS a
      JOIN intakes AS i ON i.id = a.intake_id
      LEFT JOIN application_children AS c ON c.application_id = a.id
      WHERE a.applicant_user_id = ${applicant.id}::uuid
      ORDER BY a.updated_at DESC
    `

    return jsonResponse(200, {
      applications: applications.map((application) => ({
        id: String(application.id),
        stream: String(application.stream),
        status: String(application.status),
        currentStep: String(application.current_step),
        completionPercentage: Number(application.completion_percentage),
        applicationNumber: application.application_number
          ? String(application.application_number)
          : null,
        childName: application.child_name
          ? String(application.child_name)
          : null,
        intake: {
          name: String(application.intake_name),
          year: Number(application.intake_year),
        },
        createdAt: String(application.created_at),
        updatedAt: String(application.updated_at),
      })),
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

  const input = createApplicationSchema.safeParse(parsedBody)
  if (!input.success) {
    return jsonResponse(400, {
      error: {
        code: 'INVALID_STREAM',
        message: 'Choose Stream A or Stream B.',
      },
    })
  }

  const created = await sql`
    WITH selected_intake AS (
      SELECT id, name, year, status
      FROM intakes
      WHERE status IN ('draft', 'open')
      ORDER BY
        CASE WHEN status = 'open' THEN 0 ELSE 1 END,
        year DESC,
        created_at DESC
      LIMIT 1
    )
    INSERT INTO applications (
      applicant_user_id,
      intake_id,
      stream
    )
    SELECT
      ${applicant.id}::uuid,
      id,
      ${input.data.stream}
    FROM selected_intake
    RETURNING id, stream, status, current_step, completion_percentage
  `

  if (!created[0]) {
    return jsonResponse(409, {
      error: {
        code: 'NO_AVAILABLE_INTAKE',
        message: 'No application intake is currently available.',
      },
    })
  }

  return jsonResponse(201, {
    application: {
      id: String(created[0].id),
      stream: String(created[0].stream),
      status: String(created[0].status),
      currentStep: String(created[0].current_step),
      completionPercentage: Number(created[0].completion_percentage),
    },
  })
}

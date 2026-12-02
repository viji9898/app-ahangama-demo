import type { NeonQueryFunction } from '@neondatabase/serverless'

interface AuditEvent {
  adminUserId?: string | null
  action: string
  targetType?: string | null
  targetId?: string | null
  clientAddressHash: string
  metadata?: Record<string, unknown>
}

export async function recordAdminAuditEvent(
  sql: NeonQueryFunction<false, false>,
  event: AuditEvent,
): Promise<void> {
  await sql`
    INSERT INTO admin_audit_events (
      admin_user_id,
      action,
      target_type,
      target_id,
      client_address_hash,
      metadata
    )
    VALUES (
      ${event.adminUserId || null}::uuid,
      ${event.action},
      ${event.targetType || null},
      ${event.targetId || null},
      ${event.clientAddressHash},
      ${JSON.stringify(event.metadata || {})}::jsonb
    )
  `
}

import { db } from './db';
import type { TokenPayload } from './auth';

export async function logAudit(
  actor: TokenPayload | undefined,
  action: string, entity: string, entityId: string, detail?: string,
) {
  await db.execute({
    sql: `INSERT INTO audit_log (actor_id,actor_name,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)`,
    args: [actor?.sub ?? 'system', actor?.name ?? 'Sistema', action, entity, entityId, detail ?? null],
  });
}

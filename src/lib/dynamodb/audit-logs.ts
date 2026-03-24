import { tables, type SocialAuditLog } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createAuditLog(event: SocialAuditLog): Promise<SocialAuditLog> {
  return dbPut(tables.socialAuditLogs, event);
}

export async function getAuditLogsByTenant(
  tenantId: string,
  options?: { limit?: number }
): Promise<SocialAuditLog[]> {
  return queryTenantAware<SocialAuditLog>(
    tables.socialAuditLogs,
    "tenantId = :tenantId",
    { ":tenantId": tenantId },
    tenantId,
    {
      indexName: "tenantCreatedAtIndex",
      limit: options?.limit,
    }
  );
}

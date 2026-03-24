import { tables, type SocialAnalyticsSnapshot } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createAnalyticsSnapshot(
  snapshot: SocialAnalyticsSnapshot
): Promise<SocialAnalyticsSnapshot> {
  return dbPut(tables.socialAnalyticsSnapshots, snapshot);
}

export async function getAnalyticsSnapshotsByTenant(
  tenantId: string,
  options?: { fromDate?: string; toDate?: string; limit?: number }
): Promise<SocialAnalyticsSnapshot[]> {
  const params: Record<string, unknown> = {
    ":tenantId": tenantId,
  };

  let keyCondition = "tenantId = :tenantId";

  if (options?.fromDate && options?.toDate) {
    params[":fromDate"] = options.fromDate;
    params[":toDate"] = options.toDate;
    keyCondition = "tenantId = :tenantId AND metricDate BETWEEN :fromDate AND :toDate";
  }

  return queryTenantAware<SocialAnalyticsSnapshot>(
    tables.socialAnalyticsSnapshots,
    keyCondition,
    params,
    tenantId,
    {
      indexName: "tenantDateIndex",
      limit: options?.limit,
    }
  );
}

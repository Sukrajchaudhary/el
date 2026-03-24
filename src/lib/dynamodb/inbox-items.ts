import { tables, type SocialInboxItem, type SocialInboxItemStatus } from "@/lib/Schema";
import { dbPut, getTenantAware, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createInboxItem(item: SocialInboxItem): Promise<SocialInboxItem> {
  return dbPut(tables.socialInboxItems, item);
}

export async function getInboxItemsByTenant(
  tenantId: string,
  options?: { status?: SocialInboxItemStatus; limit?: number }
): Promise<SocialInboxItem[]> {
  const params: Record<string, unknown> = {
    ":tenantId": tenantId,
  };

  let keyCondition = "tenantId = :tenantId";

  if (options?.status) {
    params[":status"] = options.status;
    keyCondition = "tenantId = :tenantId AND #status = :status";
  }

  return queryTenantAware<SocialInboxItem>(
    tables.socialInboxItems,
    keyCondition,
    params,
    tenantId,
    {
      indexName: "tenantStatusIndex",
      expressionAttributeNames: options?.status ? { "#status": "status" } : undefined,
      limit: options?.limit,
    }
  );
}

export async function updateInboxItemStatus(
  inboxItemId: string,
  tenantId: string,
  status: SocialInboxItemStatus
): Promise<SocialInboxItem | null> {
  const existing = await getTenantAware<SocialInboxItem>(
    tables.socialInboxItems,
    { inboxItemId },
    tenantId
  );

  if (!existing) {
    return null;
  }

  const now = new Date().toISOString();
  const updated: SocialInboxItem = {
    ...existing,
    status,
    repliedAt: status === "replied" ? now : existing.repliedAt,
    updatedAt: now,
  };

  return dbPut(tables.socialInboxItems, updated);
}

import { tables, type SocialMediaAsset, type SocialMediaAssetStatus } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createSocialMediaAsset(asset: SocialMediaAsset): Promise<SocialMediaAsset> {
  return dbPut(tables.socialMediaAssets, asset);
}

export async function getSocialMediaAssetsByUser(
  ownerUserId: string,
  tenantId: string,
  options?: { status?: SocialMediaAssetStatus; limit?: number }
): Promise<SocialMediaAsset[]> {
  const expressionAttributeValues: Record<string, unknown> = {
    ":ownerUserId": ownerUserId,
  };

  let filterExpression: string | undefined;
  if (options?.status) {
    expressionAttributeValues[":status"] = options.status;
    filterExpression = "status = :status";
  }

  return queryTenantAware<SocialMediaAsset>(
    tables.socialMediaAssets,
    "ownerUserId = :ownerUserId",
    expressionAttributeValues,
    tenantId,
    {
      indexName: "ownerUserIdIndex",
      filterExpression,
      limit: options?.limit,
    }
  );
}

export async function listTenantSocialMediaAssets(
  tenantId: string,
  options?: { status?: SocialMediaAssetStatus; limit?: number }
): Promise<SocialMediaAsset[]> {
  const expressionAttributeValues: Record<string, unknown> = {
    ":tenantId": tenantId,
  };

  let keyConditionExpression = "tenantId = :tenantId";
  let indexName = "tenantCreatedAtIndex";

  if (options?.status) {
    expressionAttributeValues[":status"] = options.status;
    keyConditionExpression = "tenantId = :tenantId AND #status = :status";
    indexName = "tenantStatusIndex";
  }

  return queryTenantAware<SocialMediaAsset>(
    tables.socialMediaAssets,
    keyConditionExpression,
    expressionAttributeValues,
    tenantId,
    {
      indexName,
      expressionAttributeNames: options?.status ? { "#status": "status" } : undefined,
      limit: options?.limit,
    }
  );
}

import { tables, type SocialPublishAttempt } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createPublishAttempt(attempt: SocialPublishAttempt): Promise<SocialPublishAttempt> {
  return dbPut(tables.socialPublishAttempts, attempt);
}

export async function getPublishAttemptsByScheduledPost(
  scheduledPostId: string,
  tenantId: string
): Promise<SocialPublishAttempt[]> {
  return queryTenantAware<SocialPublishAttempt>(
    tables.socialPublishAttempts,
    "scheduledPostId = :scheduledPostId",
    { ":scheduledPostId": scheduledPostId },
    tenantId,
    { indexName: "scheduledPostIdIndex" }
  );
}

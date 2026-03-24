import { dbQuery, dbPut, getTenantAware, queryTenantAware } from "@/lib/dynamodb/generic";
import { tables, type ScheduledPostStatus, type SocialScheduledPost } from "@/lib/Schema";

export async function createScheduledPost(post: SocialScheduledPost): Promise<SocialScheduledPost> {
  return dbPut(tables.socialScheduledPosts, post);
}

export async function getScheduledPostsByUser(userId: string, tenantId: string): Promise<SocialScheduledPost[]> {
  return queryTenantAware<SocialScheduledPost>(
    tables.socialScheduledPosts,
    "userId = :userId",
    { ":userId": userId },
    tenantId,
    { indexName: "userIdIndex" }
  );
}

export async function getDueScheduledPosts(
  tenantId: string,
  publishAtOrBefore: string,
  limit = 100
): Promise<SocialScheduledPost[]> {
  const records = await dbQuery<SocialScheduledPost>(
    tables.socialScheduledPosts,
    "tenantId = :tenantId AND publishAt <= :publishAt",
    {
      ":tenantId": tenantId,
      ":publishAt": publishAtOrBefore,
    },
    {
      indexName: "tenantPublishAtIndex",
      limit,
    }
  );

  return records.filter((item) => item.status === "scheduled");
}

export async function updateScheduledPostStatus(
  scheduledPostId: string,
  tenantId: string,
  status: ScheduledPostStatus,
  options?: {
    publishedAt?: string;
    errorMessage?: string;
    lastAttemptAt?: string;
    retryCount?: number;
  }
): Promise<SocialScheduledPost | null> {
  const existing = await getTenantAware<SocialScheduledPost>(
    tables.socialScheduledPosts,
    { scheduledPostId },
    tenantId
  );

  if (!existing) {
    return null;
  }

  const updated: SocialScheduledPost = {
    ...existing,
    status,
    publishedAt: options?.publishedAt || existing.publishedAt,
    errorMessage: options?.errorMessage,
    lastAttemptAt: options?.lastAttemptAt || existing.lastAttemptAt,
    retryCount:
      typeof options?.retryCount === "number"
        ? options.retryCount
        : existing.retryCount,
    updatedAt: new Date().toISOString(),
  };

  return dbPut(tables.socialScheduledPosts, updated);
}

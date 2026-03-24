import { tables, type SocialPost } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

export async function createPost(post: SocialPost): Promise<SocialPost> {
  return dbPut(tables.socialPosts, post);
}

export async function getPostsByUser(userId: string, tenantId: string): Promise<SocialPost[]> {
  return queryTenantAware<SocialPost>(
    tables.socialPosts,
    "userId = :userId",
    { ":userId": userId },
    tenantId,
    { indexName: "userIdIndex" }
  );
}

export { docClient } from "./client";
export { tables } from "@/lib/Schema";
export type {
  SocialProfile,
  SocialPost,
  SocialAccount,
  SocialScheduledPost,
  SocialMediaAsset,
  SocialMediaAssetStatus,
  SocialPublishAttempt,
  SocialAnalyticsSnapshot,
  SocialInboxItem,
  SocialInboxItemStatus,
  SocialAuditLog,
  ScheduledPostStatus,
  SocialPlatform,
} from "@/lib/Schema";
export {
  dbDelete,
  dbGet,
  dbPut,
  dbQuery,
  getTenantAware,
  queryTenantAware,
} from "./generic";
export type { GetOptions, QueryOptions } from "./generic";
export { getSocialProfile, createOrUpdateProfile } from "./profiles";
export { createPost, getPostsByUser } from "./posts";
export {
  createSocialAccount,
  getSocialAccountById,
  getSocialAccountsByUser,
  getSocialAccountByPlatform,
  updateSocialAccount,
  disconnectSocialAccount,
} from "@/lib/dynamodb/accounts";
export {
  createScheduledPost,
  getScheduledPostsByUser,
  getDueScheduledPosts,
  updateScheduledPostStatus,
} from "@/lib/dynamodb/scheduled-posts";
export {
  createSocialMediaAsset,
  getSocialMediaAssetsByUser,
  listTenantSocialMediaAssets,
} from "@/lib/dynamodb/media-assets";
export {
  createPublishAttempt,
  getPublishAttemptsByScheduledPost,
} from "@/lib/dynamodb/publish-attempts";
export {
  createAnalyticsSnapshot,
  getAnalyticsSnapshotsByTenant,
} from "@/lib/dynamodb/analytics-snapshots";
export {
  createInboxItem,
  getInboxItemsByTenant,
  updateInboxItemStatus,
} from "@/lib/dynamodb/inbox-items";
export {
  createAuditLog,
  getAuditLogsByTenant,
} from "@/lib/dynamodb/audit-logs";

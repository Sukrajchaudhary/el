import type { Schema } from "../../../amplify/data/resource";

export type SocialProfile = Schema["SocialProfile"]["type"];
export type SocialPost = Schema["SocialPost"]["type"];
export type SocialAccount = Schema["SocialAccount"]["type"];
export type SocialScheduledPost = Schema["SocialScheduledPost"]["type"];
export type SocialMediaAsset = Schema["SocialMediaAsset"]["type"];
export type SocialPublishAttempt = Schema["SocialPublishAttempt"]["type"];
export type SocialAnalyticsSnapshot = Schema["SocialAnalyticsSnapshot"]["type"];
export type SocialInboxItem = Schema["SocialInboxItem"]["type"];
export type SocialAuditLog = Schema["SocialAuditLog"]["type"];

export type SocialPlatform = Schema["SocialPlatform"]["type"];
export type ScheduledPostStatus = Schema["ScheduledPostStatus"]["type"];
export type SocialMediaAssetStatus = Schema["SocialMediaAssetStatus"]["type"];
export type SocialInboxItemStatus = Schema["SocialInboxItemStatus"]["type"];

/** Use for `create` inputs — excludes auto-managed fields where applicable */
export type SocialAuditLogCreate = Schema["SocialAuditLog"]["createType"];
export type SocialAnalyticsSnapshotCreate = Schema["SocialAnalyticsSnapshot"]["createType"];
export type SocialPublishAttemptCreate = Schema["SocialPublishAttempt"]["createType"];

export type SocialProfile = {
  tenantId: string;
  userId: string;
  email: string;
  displayName: string;
  bio?: string;
  avatar?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialPost = {
  tenantId: string;
  tenantUserKey?: string;
  postId: string;
  userId: string;
  content: string;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialComment = {
  tenantId: string;
  tenantPostKey?: string;
  commentId: string;
  postId: string;
  userId: string;
  content: string;
  likesCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialLike = {
  tenantId: string;
  likeId: string;
  postId: string;
  userId: string;
  createdAt: string;
};

export type SocialPlatform =
  | "facebook"
  | "instagram"
  | "linkedin"
  | "x"
  | "tiktok"
  | "youtube";

export type ScheduledPostStatus =
  | "draft"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed"
  | "partially_published"
  | "cancelled";

export type SocialAccount = {
  PK: string;
  SK: string;
  tenantId: string;
  accountId: string;
  userId: string;
  platform: SocialPlatform;
  platformAccountId: string;
  accountName: string;
  accountType?: "personal" | "business" | "creator";
  scopes?: string[];
  accessTokenEncrypted: string;
  refreshTokenEncrypted?: string;
  tokenType?: string;
  providerTokenId?: string;
  tokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
  tokenStatus: "active" | "expired" | "requires_reauth" | "revoked";
  isConnected: boolean;
  lastRefreshedAt?: string;
  disconnectedAt?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type SocialScheduledPost = {
  tenantId: string;
  scheduledPostId: string;
  userId: string;
  content: string;
  hashtags?: string[];
  hashtagsNormalized?: string[];
  mediaAssetIds?: string[];
  platforms: SocialPlatform[];
  status: ScheduledPostStatus;
  timezone?: string;
  publishAt?: string;
  publishedAt?: string;
  errorMessage?: string;
  retryCount?: number;
  idempotencyKey?: string;
  lastAttemptAt?: string;
  externalPostIds?: Partial<Record<SocialPlatform, string>>;
  createdAt: string;
  updatedAt: string;
};

export type SocialMediaAssetStatus =
  | "uploaded"
  | "processed"
  | "failed"
  | "archived";

export type SocialMediaAsset = {
  tenantId: string;
  mediaAssetId: string;
  ownerUserId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  checksumSha256?: string;
  s3KeyOriginal: string;
  s3KeyDerived?: string;
  status: SocialMediaAssetStatus;
  processingError?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
};

export type SocialPublishAttempt = {
  publishAttemptId: string;
  tenantId: string;
  scheduledPostId: string;
  platform: SocialPlatform;
  status: "success" | "failed" | "retrying";
  attemptNumber: number;
  externalPostId?: string;
  errorMessage?: string;
  createdAt: string;
};

export type SocialAnalyticsSnapshot = {
  snapshotId: string;
  tenantId: string;
  platform: SocialPlatform;
  accountId: string;
  externalPostId?: string;
  metricDate: string;
  impressions?: number;
  reach?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  clicks?: number;
  saves?: number;
  views?: number;
  engagementTotal?: number;
  engagementRate?: number;
  rawPayload?: Record<string, unknown>;
  createdAt: string;
};

export type SocialInboxItemStatus = "unread" | "read" | "replied";

export type SocialInboxItem = {
  inboxItemId: string;
  tenantId: string;
  platform: SocialPlatform;
  accountId: string;
  externalItemId: string;
  externalPostId?: string;
  itemType: "comment" | "reply" | "message";
  authorName?: string;
  authorId?: string;
  content: string;
  status: SocialInboxItemStatus;
  receivedAt: string;
  repliedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type SocialAuditLog = {
  eventId: string;
  tenantId: string;
  actorUserId: string;
  action: string;
  resourceType: "account" | "post" | "scheduledPost" | "media" | "inbox" | "analytics";
  resourceId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
};

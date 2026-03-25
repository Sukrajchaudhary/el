import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

const schema = a.schema({
  SocialPlatform: a.enum(["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"]),
  ScheduledPostStatus: a.enum([
    "draft",
    "scheduled",
    "publishing",
    "published",
    "failed",
    "partially_published",
    "cancelled",
  ]),
  SocialMediaAssetStatus: a.enum(["uploaded", "processed", "failed", "archived"]),
  SocialTokenStatus: a.enum(["active", "expired", "requires_reauth", "revoked"]),
  SocialAccountType: a.enum(["personal", "business", "creator"]),
  SocialPublishAttemptStatus: a.enum(["success", "failed", "retrying"]),
  SocialInboxItemType: a.enum(["comment", "reply", "message"]),
  SocialInboxItemStatus: a.enum(["unread", "read", "replied"]),
  SocialAuditResourceType: a.enum(["account", "post", "scheduledPost", "media", "inbox", "analytics"]),

  SocialProfile: a
    .model({
      tenantId: a.string().required(),
      userId: a.string().required(),
      email: a.string().required(),
      displayName: a.string().required(),
      bio: a.string(),
      avatar: a.string(),
      followersCount: a.integer().required(),
      followingCount: a.integer().required(),
      postsCount: a.integer().required(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["userId"])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialPost: a
    .model({
      tenantId: a.string().required(),
      tenantUserKey: a.string(),
      postId: a.string().required(),
      userId: a.string().required(),
      content: a.string().required(),
      likesCount: a.integer().required(),
      commentsCount: a.integer().required(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["postId"])
    .secondaryIndexes((index) => [index("userId")])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialAccount: a
    .model({
      PK: a.string().required(),
      SK: a.string().required(),
      tenantId: a.string().required(),
      accountId: a.string().required(),
      userId: a.string().required(),
      platform: a.ref("SocialPlatform").required(),
      platformAccountId: a.string().required(),
      accountName: a.string().required(),
      accountType: a.ref("SocialAccountType"),
      scopes: a.string().array(),
      accessTokenEncrypted: a.string().required(),
      refreshTokenEncrypted: a.string(),
      tokenType: a.string(),
      providerTokenId: a.string(),
      tokenExpiresAt: a.string(),
      refreshTokenExpiresAt: a.string(),
      tokenStatus: a.ref("SocialTokenStatus").required(),
      isConnected: a.boolean().required(),
      lastRefreshedAt: a.string(),
      disconnectedAt: a.string(),
      metadata: a.json(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["accountId"])
    .secondaryIndexes((index) => [
      index("PK").sortKeys(["SK"]).queryField("listSocialAccountByPK"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialScheduledPost: a
    .model({
      tenantId: a.string().required(),
      scheduledPostId: a.string().required(),
      userId: a.string().required(),
      content: a.string().required(),
      hashtags: a.string().array(),
      hashtagsNormalized: a.string().array(),
      mediaAssetIds: a.string().array(),
      platforms: a.ref("SocialPlatform").array().required(),
      status: a.ref("ScheduledPostStatus").required(),
      timezone: a.string(),
      publishAt: a.string(),
      publishedAt: a.string(),
      errorMessage: a.string(),
      retryCount: a.integer(),
      idempotencyKey: a.string(),
      lastAttemptAt: a.string(),
      externalPostIds: a.json(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["scheduledPostId"])
    .secondaryIndexes((index) => [
      index("userId"),
      index("tenantId")
        .sortKeys(["publishAt"])
        .queryField("listSocialScheduledPostByTenantIdAndPublishAt"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialMediaAsset: a
    .model({
      tenantId: a.string().required(),
      mediaAssetId: a.string().required(),
      ownerUserId: a.string().required(),
      fileName: a.string().required(),
      mimeType: a.string().required(),
      fileSizeBytes: a.integer().required(),
      width: a.integer(),
      height: a.integer(),
      durationSeconds: a.integer(),
      checksumSha256: a.string(),
      s3KeyOriginal: a.string().required(),
      s3KeyDerived: a.string(),
      status: a.ref("SocialMediaAssetStatus").required(),
      processingError: a.string(),
      tags: a.string().array(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["mediaAssetId"])
    .secondaryIndexes((index) => [
      index("ownerUserId"),
      index("tenantId")
        .sortKeys(["status"])
        .queryField("listSocialMediaAssetByTenantIdAndStatus"),
      index("tenantId")
        .sortKeys(["createdAt"])
        .queryField("listSocialMediaAssetByTenantIdAndCreatedAt"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialPublishAttempt: a
    .model({
      publishAttemptId: a.string().required(),
      tenantId: a.string().required(),
      scheduledPostId: a.string().required(),
      platform: a.ref("SocialPlatform").required(),
      status: a.ref("SocialPublishAttemptStatus").required(),
      attemptNumber: a.integer().required(),
      externalPostId: a.string(),
      errorMessage: a.string(),
      createdAt: a.string().required(),
    })
    .identifier(["publishAttemptId"])
    .secondaryIndexes((index) => [
      index("scheduledPostId").queryField("listSocialPublishAttemptByScheduledPostId"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialAnalyticsSnapshot: a
    .model({
      snapshotId: a.string().required(),
      tenantId: a.string().required(),
      platform: a.ref("SocialPlatform").required(),
      accountId: a.string().required(),
      externalPostId: a.string(),
      metricDate: a.string().required(),
      impressions: a.integer(),
      reach: a.integer(),
      likes: a.integer(),
      comments: a.integer(),
      shares: a.integer(),
      clicks: a.integer(),
      saves: a.integer(),
      views: a.integer(),
      engagementTotal: a.integer(),
      engagementRate: a.float(),
      rawPayload: a.json(),
      createdAt: a.string().required(),
    })
    .identifier(["snapshotId"])
    .secondaryIndexes((index) => [
      index("tenantId")
        .sortKeys(["metricDate"])
        .queryField("listSocialAnalyticsSnapshotByTenantIdAndMetricDate"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialInboxItem: a
    .model({
      inboxItemId: a.string().required(),
      tenantId: a.string().required(),
      platform: a.ref("SocialPlatform").required(),
      accountId: a.string().required(),
      externalItemId: a.string().required(),
      externalPostId: a.string(),
      itemType: a.ref("SocialInboxItemType").required(),
      authorName: a.string(),
      authorId: a.string(),
      content: a.string().required(),
      status: a.ref("SocialInboxItemStatus").required(),
      receivedAt: a.string().required(),
      repliedAt: a.string(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["inboxItemId"])
    .secondaryIndexes((index) => [
      index("tenantId")
        .sortKeys(["status"])
        .queryField("listSocialInboxItemByTenantIdAndStatus"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),

  SocialAuditLog: a
    .model({
      eventId: a.string().required(),
      tenantId: a.string().required(),
      actorUserId: a.string().required(),
      action: a.string().required(),
      resourceType: a.ref("SocialAuditResourceType").required(),
      resourceId: a.string().required(),
      metadata: a.json(),
      ipAddress: a.string(),
      userAgent: a.string(),
      createdAt: a.string().required(),
    })
    .identifier(["eventId"])
    .secondaryIndexes((index) => [
      index("tenantId").sortKeys(["createdAt"]).queryField("listSocialAuditLogByTenantIdAndCreatedAt"),
    ])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: {
      expiresInDays: 365,
    },
  },
});

export interface TableSchema {
  tableName: string;
  env?: string;
  primaryKey: string;
  sortKey?: string;
  indexes?: Record<string, { key: string; sortKey?: string }>;
}

function normalizeNamePart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function buildTableName(resource: string, env?: string): string {
  const namespaceRaw = process.env.SOCIAL_TABLE_NAMESPACE?.trim() || "";
  const stageRaw =
    env ||
    process.env.SOCIAL_TABLE_STAGE?.trim() ||
    (process.env.NODE_ENV === "production" ? "prod" : "dev");

  const namespace = normalizeNamePart(namespaceRaw);
  const stage = normalizeNamePart(stageRaw) || "dev";

  if (namespace) {
    return `social-${resource}-${namespace}`;
  }

  return `social-${resource}-${stage}`;
}

export const tableRegistry: Record<string, TableSchema> = {
  socialProfiles: {
    tableName: buildTableName("profiles"),
    primaryKey: "userId",
    indexes: {
      emailIndex: { key: "email" },
    },
  },
  socialPosts: {
    tableName: buildTableName("posts"),
    primaryKey: "postId",
    indexes: {
      userIdIndex: { key: "userId" },
      tenantIndex: { key: "tenantId" },
    },
  },
  socialAccounts: {
    tableName: buildTableName("accounts"),
    primaryKey: "PK",
    sortKey: "SK",
    indexes: {
      tenantIndex: { key: "tenantId" },
      accountIdIndex: { key: "accountId" },
      platformUserIndex: { key: "platform", sortKey: "userId" },
    },
  },
  socialScheduledPosts: {
    tableName: buildTableName("scheduled-posts"),
    primaryKey: "scheduledPostId",
    indexes: {
      userIdIndex: { key: "userId" },
      tenantPublishAtIndex: { key: "tenantId", sortKey: "publishAt" },
      tenantStatusIndex: { key: "tenantId", sortKey: "status" },
    },
  },
  socialMediaAssets: {
    tableName: buildTableName("media-assets"),
    primaryKey: "mediaAssetId",
    indexes: {
      ownerUserIdIndex: { key: "ownerUserId" },
      tenantStatusIndex: { key: "tenantId", sortKey: "status" },
      tenantCreatedAtIndex: { key: "tenantId", sortKey: "createdAt" },
    },
  },
  socialPublishAttempts: {
    tableName: buildTableName("publish-attempts"),
    primaryKey: "publishAttemptId",
    indexes: {
      scheduledPostIdIndex: { key: "scheduledPostId" },
      tenantCreatedAtIndex: { key: "tenantId", sortKey: "createdAt" },
    },
  },
  socialAnalyticsSnapshots: {
    tableName: buildTableName("analytics-snapshots"),
    primaryKey: "snapshotId",
    indexes: {
      tenantDateIndex: { key: "tenantId", sortKey: "metricDate" },
      accountDateIndex: { key: "accountId", sortKey: "metricDate" },
      externalPostDateIndex: { key: "externalPostId", sortKey: "metricDate" },
    },
  },
  socialInboxItems: {
    tableName: buildTableName("inbox-items"),
    primaryKey: "inboxItemId",
    indexes: {
      tenantStatusIndex: { key: "tenantId", sortKey: "status" },
      accountReceivedIndex: { key: "accountId", sortKey: "receivedAt" },
      externalItemIdIndex: { key: "externalItemId" },
    },
  },
  socialAuditLogs: {
    tableName: buildTableName("audit-logs"),
    primaryKey: "eventId",
    indexes: {
      tenantCreatedAtIndex: { key: "tenantId", sortKey: "createdAt" },
      actorCreatedAtIndex: { key: "actorUserId", sortKey: "createdAt" },
      resourceCreatedAtIndex: { key: "resourceId", sortKey: "createdAt" },
    },
  },
};

export const tables = Object.fromEntries(
  Object.entries(tableRegistry).map(([key, schema]) => [key, schema.tableName])
) as Record<keyof typeof tableRegistry, string>;

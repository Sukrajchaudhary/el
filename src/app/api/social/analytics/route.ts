import { NextRequest, NextResponse } from "next/server";
import type {
  SocialAnalyticsSnapshot,
  SocialAnalyticsSnapshotCreate,
  SocialPlatform,
} from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";
import { callPlatformApi, getValidPlatformAccessToken, SUPPORTED_SOCIAL_PLATFORMS } from "@/lib/oauth";
import { v4 as uuidv4 } from "uuid";
import { createSocialAuditLogRecord } from "@/lib/data/social-audit-log";

async function createAnalyticsSnapshotRecord(
  snapshot: SocialAnalyticsSnapshotCreate
): Promise<SocialAnalyticsSnapshot> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAnalyticsSnapshot.create({
    snapshotId: snapshot.snapshotId,
    tenantId: snapshot.tenantId,
    platform: snapshot.platform,
    accountId: snapshot.accountId,
    externalPostId: snapshot.externalPostId ?? undefined,
    metricDate: snapshot.metricDate,
    impressions: snapshot.impressions ?? undefined,
    reach: snapshot.reach ?? undefined,
    likes: snapshot.likes ?? undefined,
    comments: snapshot.comments ?? undefined,
    shares: snapshot.shares ?? undefined,
    clicks: snapshot.clicks ?? undefined,
    saves: snapshot.saves ?? undefined,
    views: snapshot.views ?? undefined,
    engagementTotal: snapshot.engagementTotal ?? undefined,
    engagementRate: snapshot.engagementRate ?? undefined,
    rawPayload: snapshot.rawPayload ?? undefined,
    createdAt: snapshot.createdAt,
  });
  throwOnClientErrors(errors, "createSocialAnalyticsSnapshot");
  return stripAmplifyModel(data as SocialAnalyticsSnapshot)!;
}

type NormalizedAnalytics = {
  platform: SocialPlatform;
  entityId: string;
  collectedAt: string;
  metrics: {
    impressions?: number;
    reach?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    saves?: number;
    views?: number;
    watchTimeSeconds?: number;
    engagementRate?: number;
  };
  raw: unknown;
};

function isSocialPlatform(value: string): value is SocialPlatform {
  return (SUPPORTED_SOCIAL_PLATFORMS as string[]).includes(value);
}

function asNumber(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeAnalytics(platform: SocialPlatform, entityId: string, raw: Record<string, unknown>): NormalizedAnalytics {
  if (platform === "x") {
    const metrics = (raw.organic_metrics || raw.public_metrics || {}) as Record<string, unknown>;
    return {
      platform,
      entityId,
      collectedAt: new Date().toISOString(),
      metrics: {
        impressions: asNumber(metrics.impression_count),
        likes: asNumber(metrics.like_count),
        comments: asNumber(metrics.reply_count),
        shares: asNumber(metrics.retweet_count),
      },
      raw,
    };
  }

  if (platform === "linkedin") {
    return {
      platform,
      entityId,
      collectedAt: new Date().toISOString(),
      metrics: {
        impressions: asNumber(raw.impressionCount),
        likes: asNumber(raw.likeCount),
        comments: asNumber(raw.commentCount),
        shares: asNumber(raw.shareCount),
      },
      raw,
    };
  }

  if (platform === "youtube") {
    return {
      platform,
      entityId,
      collectedAt: new Date().toISOString(),
      metrics: {
        views: asNumber(raw.views),
        likes: asNumber(raw.likes),
        comments: asNumber(raw.comments),
        watchTimeSeconds: asNumber(raw.estimatedMinutesWatched) ? asNumber(raw.estimatedMinutesWatched)! * 60 : undefined,
      },
      raw,
    };
  }

  return {
    platform,
    entityId,
    collectedAt: new Date().toISOString(),
    metrics: {
      impressions: asNumber(raw.impressions),
      reach: asNumber(raw.reach),
      likes: asNumber(raw.likes),
      comments: asNumber(raw.comments),
      shares: asNumber(raw.shares),
      saves: asNumber(raw.saves),
      views: asNumber(raw.views),
    },
    raw,
  };
}

function buildAnalyticsRequest(platform: SocialPlatform, externalPostId: string, token: string): { url: string; headers: Record<string, string> } {
  if (platform === "x") {
    return {
      url: `https://api.twitter.com/2/tweets/${encodeURIComponent(externalPostId)}?tweet.fields=public_metrics,organic_metrics`,
      headers: { Authorization: `Bearer ${token}` },
    };
  }

  if (platform === "linkedin") {
    return {
      url: `https://api.linkedin.com/v2/socialActions/${encodeURIComponent(externalPostId)}`,
      headers: { Authorization: `Bearer ${token}` },
    };
  }

  if (platform === "youtube") {
    return {
      url: `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(externalPostId)}`,
      headers: { Authorization: `Bearer ${token}` },
    };
  }

  return {
    url: `https://graph.facebook.com/v23.0/${encodeURIComponent(externalPostId)}/insights?metric=impressions,reach,post_engaged_users&access_token=${encodeURIComponent(token)}`,
    headers: {},
  };
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const platformRaw = req.nextUrl.searchParams.get("platform") || "";
      const externalPostId = req.nextUrl.searchParams.get("externalPostId") || "";

      if (!isSocialPlatform(platformRaw)) {
        return NextResponse.json({ error: "Unsupported platform" }, { status: 400 });
      }

      if (!externalPostId) {
        return NextResponse.json({ error: "externalPostId is required" }, { status: 400 });
      }

      const { accessToken } = await getValidPlatformAccessToken({
        userId: auth.userId,
        tenantId: auth.tenantId,
        platform: platformRaw,
      });

      const request = buildAnalyticsRequest(platformRaw, externalPostId, accessToken);
      const raw = await callPlatformApi<Record<string, unknown>>(request.url, {
        headers: request.headers,
        retries: 3,
      });

      const normalized = normalizeAnalytics(platformRaw, externalPostId, raw);

      const now = new Date().toISOString();
      const metricDate = now.slice(0, 10);
      const engagementTotal =
        (normalized.metrics.likes || 0) +
        (normalized.metrics.comments || 0) +
        (normalized.metrics.shares || 0) +
        (normalized.metrics.saves || 0);

      await createAnalyticsSnapshotRecord({
        snapshotId: uuidv4(),
        tenantId: auth.tenantId,
        platform: platformRaw,
        accountId: `${auth.userId}:${platformRaw}`,
        externalPostId,
        metricDate,
        impressions: normalized.metrics.impressions,
        reach: normalized.metrics.reach,
        likes: normalized.metrics.likes,
        comments: normalized.metrics.comments,
        shares: normalized.metrics.shares,
        clicks: undefined,
        saves: normalized.metrics.saves,
        views: normalized.metrics.views,
        engagementTotal,
        engagementRate:
          normalized.metrics.impressions && normalized.metrics.impressions > 0
            ? (engagementTotal / normalized.metrics.impressions) * 100
            : undefined,
        rawPayload: raw,
        createdAt: now,
      });

      await createSocialAuditLogRecord({
        eventId: uuidv4(),
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: "analytics.fetch",
        resourceType: "analytics",
        resourceId: externalPostId,
        metadata: { platform: platformRaw },
        createdAt: now,
      });

      return NextResponse.json({ analytics: normalized }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, error instanceof Error ? error.message : "Failed to fetch analytics");
  }
}

import { NextRequest, NextResponse } from "next/server";
import type {
  ScheduledPostStatus,
  SocialPlatform,
  SocialPost,
  SocialPublishAttempt,
  SocialPublishAttemptCreate,
  SocialScheduledPost,
} from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";
import { v4 as uuidv4 } from "uuid";
import { callPlatformApi, getValidPlatformAccessToken } from "@/lib/oauth";
import { createSocialAuditLogRecord } from "@/lib/data/social-audit-log";

async function createPostRecord(post: SocialPost): Promise<SocialPost> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialPost.create({
    tenantId: post.tenantId,
    tenantUserKey: post.tenantUserKey ?? undefined,
    postId: post.postId,
    userId: post.userId,
    content: post.content,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  });
  throwOnClientErrors(errors, "createSocialPost");
  return stripAmplifyModel(data as SocialPost)!;
}

async function getScheduledPostsByUserRecords(userId: string, tenantId: string): Promise<SocialScheduledPost[]> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialScheduledPost.listSocialScheduledPostByUserId(
    { userId },
    { limit: 500 }
  );
  throwOnClientErrors(errors, "listSocialScheduledPostByUserId");
  return (data ?? [])
    .filter((r): r is NonNullable<typeof r> => r != null && r.tenantId === tenantId)
    .map((r) => stripAmplifyModel(r as SocialScheduledPost)!);
}

async function createScheduledPostRecord(post: SocialScheduledPost): Promise<SocialScheduledPost> {
  const client = getAmplifyDataClient();
  const externalPostIdsValue =
    post.externalPostIds == null
      ? undefined
      : typeof post.externalPostIds === "string"
      ? post.externalPostIds
      : JSON.stringify(post.externalPostIds);

  const { data, errors } = await client.models.SocialScheduledPost.create({
    tenantId: post.tenantId,
    scheduledPostId: post.scheduledPostId,
    userId: post.userId,
    content: post.content,
    hashtags: post.hashtags ?? undefined,
    hashtagsNormalized: post.hashtagsNormalized ?? undefined,
    mediaAssetIds: post.mediaAssetIds ?? undefined,
    platforms: post.platforms,
    status: post.status,
    timezone: post.timezone ?? undefined,
    publishAt: post.publishAt ?? undefined,
    publishedAt: post.publishedAt ?? undefined,
    errorMessage: post.errorMessage ?? undefined,
    retryCount: post.retryCount ?? undefined,
    idempotencyKey: post.idempotencyKey ?? undefined,
    lastAttemptAt: post.lastAttemptAt ?? undefined,
    externalPostIds: externalPostIdsValue,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  });
  throwOnClientErrors(errors, "createSocialScheduledPost");
  return stripAmplifyModel(data as SocialScheduledPost)!;
}

async function createPublishAttemptRecord(attempt: SocialPublishAttemptCreate): Promise<SocialPublishAttempt> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialPublishAttempt.create({
    publishAttemptId: attempt.publishAttemptId,
    tenantId: attempt.tenantId,
    scheduledPostId: attempt.scheduledPostId,
    platform: attempt.platform,
    status: attempt.status,
    attemptNumber: attempt.attemptNumber,
    externalPostId: attempt.externalPostId ?? undefined,
    errorMessage: attempt.errorMessage ?? undefined,
    createdAt: attempt.createdAt,
  });
  throwOnClientErrors(errors, "createSocialPublishAttempt");
  return stripAmplifyModel(data as SocialPublishAttempt)!;
}

const ALLOWED_PLATFORMS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];
const ALLOWED_STATUSES: ScheduledPostStatus[] = [
  "draft",
  "scheduled",
  "publishing",
  "published",
  "failed",
  "partially_published",
  "cancelled",
];

type DirectPublishResult = {
  platform: SocialPlatform;
  ok: boolean;
  externalPostId?: string;
  error?: string;
};

function buildFinalCaption(content: string, hashtags?: string[]): string {
  if (!hashtags || hashtags.length === 0) {
    return content;
  }
  return `${content}\n\n${hashtags.join(" ")}`;
}

async function publishNowToPlatform(params: {
  platform: SocialPlatform;
  tenantId: string;
  userId: string;
  content: string;
  hashtags?: string[];
}): Promise<DirectPublishResult> {
  const { platform, tenantId, userId, content, hashtags } = params;

  try {
    const { accessToken, account } = await getValidPlatformAccessToken({
      platform,
      tenantId,
      userId,
    });
    const finalCaption = buildFinalCaption(content, hashtags);

    if (platform === "x") {
      const response = await callPlatformApi<{ data?: { id?: string } }>(
        "https://api.twitter.com/2/tweets",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: {
            text: finalCaption,
          },
          retries: 2,
        }
      );

      return {
        platform,
        ok: true,
        externalPostId: response.data?.id,
      };
    }

    if (platform === "facebook") {
      const body = new URLSearchParams({
        message: finalCaption,
        access_token: accessToken,
      });

      const response = await fetch(
        `https://graph.facebook.com/v23.0/${encodeURIComponent(account.platformAccountId)}/feed`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        }
      );

      const data = (await response.json()) as { id?: string; error?: { message?: string } };
      if (!response.ok) {
        throw new Error(data.error?.message || `Facebook post failed with ${response.status}`);
      }

      return {
        platform,
        ok: true,
        externalPostId: data.id,
      };
    }

    if (platform === "linkedin") {
      const authorUrn = `urn:li:person:${account.platformAccountId}`;
      const response = await callPlatformApi<{ id?: string }>("https://api.linkedin.com/v2/ugcPosts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: {
          author: authorUrn,
          lifecycleState: "PUBLISHED",
          specificContent: {
            "com.linkedin.ugc.ShareContent": {
              shareCommentary: {
                text: finalCaption,
              },
              shareMediaCategory: "NONE",
            },
          },
          visibility: {
            "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
          },
        },
        retries: 2,
      });

      return {
        platform,
        ok: true,
        externalPostId: response.id,
      };
    }

    throw new Error(`${platform} direct text posting is not supported yet`);
  } catch (error) {
    return {
      platform,
      ok: false,
      error: error instanceof Error ? error.message : "Unknown publish error",
    };
  }
}

function parsePlatforms(value: unknown): SocialPlatform[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const platforms = value.filter(
    (item): item is SocialPlatform => typeof item === "string" && ALLOWED_PLATFORMS.includes(item as SocialPlatform)
  );

  return Array.from(new Set(platforms));
}

function parseStatus(value: unknown): ScheduledPostStatus {
  if (typeof value !== "string") {
    return "draft";
  }

  return ALLOWED_STATUSES.includes(value as ScheduledPostStatus)
    ? (value as ScheduledPostStatus)
    : "draft";
}

function normalizeHashtags(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const normalized = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0)
    .map((item) => (item.startsWith("#") ? item : `#${item}`))
    .filter((item) => /^#[a-z0-9_]{1,50}$/.test(item));

  if (normalized.length === 0) {
    return undefined;
  }

  return Array.from(new Set(normalized));
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const requestedUserId = req.nextUrl.searchParams.get("userId");
      const userId = requestedUserId || auth.userId;

      if (!auth.isAdmin && userId !== auth.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const scheduledPosts = await getScheduledPostsByUserRecords(userId, auth.tenantId);
      return NextResponse.json({ scheduledPosts }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function POST(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
    const body = await req.json();
    const { content, hashtags, mediaAssetIds, platforms, publishAt, timezone, status, postNow, idempotencyKey } = body;

    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json({ error: "content is required and cannot be empty" }, { status: 400 });
    }

    const parsedPlatforms = parsePlatforms(platforms);
    if (parsedPlatforms.length === 0) {
      return NextResponse.json({ error: "at least one platform is required" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const normalizedStatus = postNow === true ? "published" : parseStatus(status);
    const normalizedHashtags = normalizeHashtags(hashtags);

    let directPublishResults: DirectPublishResult[] = [];
    let finalStatus: ScheduledPostStatus = normalizedStatus;
    let finalErrorMessage: string | undefined;
    let externalPostIds: Partial<Record<SocialPlatform, string>> | undefined;

    if (postNow === true) {
      directPublishResults = await Promise.all(
        parsedPlatforms.map((platform) =>
          publishNowToPlatform({
            platform,
            tenantId: auth.tenantId,
            userId: auth.userId,
            content: content.trim(),
            hashtags: normalizedHashtags,
          })
        )
      );

      const successCount = directPublishResults.filter((result) => result.ok).length;
      const failedResults = directPublishResults.filter((result) => !result.ok);

      if (successCount === parsedPlatforms.length) {
        finalStatus = "published";
      } else if (successCount > 0) {
        finalStatus = "partially_published";
      } else {
        finalStatus = "failed";
      }

      if (failedResults.length > 0) {
        finalErrorMessage = failedResults
          .map((result) => `${result.platform}: ${result.error || "Failed"}`)
          .join(" | ");
      }

      externalPostIds = directPublishResults.reduce<Partial<Record<SocialPlatform, string>>>((acc, result) => {
        if (result.ok && result.externalPostId) {
          acc[result.platform] = result.externalPostId;
        }
        return acc;
      }, {});

      if (successCount > 0) {
        await createPostRecord({
          tenantId: auth.tenantId,
          tenantUserKey: `${auth.tenantId}#${auth.userId}`,
          postId: uuidv4(),
          userId: auth.userId,
          content: content.trim(),
          likesCount: 0,
          commentsCount: 0,
          createdAt: now,
          updatedAt: now,
        });
      }

    }

    const scheduledPost: SocialScheduledPost = {
      tenantId: auth.tenantId,
      scheduledPostId: uuidv4(),
      userId: auth.userId,
      content: content.trim(),
      hashtags: Array.isArray(hashtags) ? hashtags.filter((item): item is string => typeof item === "string") : undefined,
      hashtagsNormalized: normalizedHashtags,
      mediaAssetIds: Array.isArray(mediaAssetIds)
        ? mediaAssetIds.filter((item): item is string => typeof item === "string")
        : undefined,
      platforms: parsedPlatforms,
      status: finalStatus,
      timezone: typeof timezone === "string" ? timezone : undefined,
      publishAt:
        postNow === true
          ? now
          : typeof publishAt === "string" && publishAt.trim().length > 0
          ? publishAt
          : undefined,
      publishedAt: postNow === true ? now : undefined,
      errorMessage: finalErrorMessage,
      retryCount: postNow === true ? 1 : 0,
      idempotencyKey:
        typeof idempotencyKey === "string" && idempotencyKey.trim().length > 0
          ? idempotencyKey.trim()
          : uuidv4(),
      lastAttemptAt: postNow === true ? now : undefined,
      externalPostIds,
      createdAt: now,
      updatedAt: now,
    };

    if (scheduledPost.status === "scheduled" && !scheduledPost.publishAt) {
      return NextResponse.json({ error: "publishAt is required when status is scheduled" }, { status: 400 });
    }

    const created = await createScheduledPostRecord(scheduledPost);

    if (postNow === true && directPublishResults.length > 0) {
      await Promise.all(
        directPublishResults.map((result) =>
          createPublishAttemptRecord({
            publishAttemptId: uuidv4(),
            tenantId: auth.tenantId,
            scheduledPostId: created.scheduledPostId,
            platform: result.platform,
            status: result.ok ? "success" : "failed",
            attemptNumber: 1,
            externalPostId: result.externalPostId,
            errorMessage: result.error,
            createdAt: now,
          })
        )
      );
    }

    await createSocialAuditLogRecord({
      eventId: uuidv4(),
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: postNow === true ? "scheduled.post.publish_now" : "scheduled.post.create",
      resourceType: "scheduledPost",
      resourceId: created.scheduledPostId,
      metadata: {
        status: created.status,
        platforms: created.platforms,
      },
      createdAt: now,
    });

    return NextResponse.json(
      {
        ...created,
        publishResults: directPublishResults,
      },
      { status: 201 }
    );
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

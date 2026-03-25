import { NextRequest, NextResponse } from "next/server";
import type { SocialPost } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { v4 as uuidv4 } from "uuid";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";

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

async function getPostsByUserRecords(userId: string, tenantId: string): Promise<SocialPost[]> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialPost.listSocialPostByUserId({ userId }, { limit: 500 });
  throwOnClientErrors(errors, "listSocialPostByUserId");
  const items = data ?? [];
  return items
    .filter((p): p is NonNullable<typeof p> => p != null && p.tenantId === tenantId)
    .map((p) => stripAmplifyModel(p as SocialPost)!);
}

function parseContent(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const requestedUserId = req.nextUrl.searchParams.get("userId");
      const userId = requestedUserId || auth.userId;

      if (!auth.isAdmin && userId !== auth.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const posts = await getPostsByUserRecords(userId, auth.tenantId);
      return NextResponse.json({ posts }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function POST(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const body = await req.json();
      const content = parseContent(body?.content);

      if (!content) {
        return NextResponse.json({ error: "content is required and cannot be empty" }, { status: 400 });
      }

      const post: SocialPost = {
        tenantId: auth.tenantId,
        tenantUserKey: `${auth.tenantId}#${auth.userId}`,
        postId: uuidv4(),
        userId: auth.userId,
        content,
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const created = await createPostRecord(post);
      return NextResponse.json(created, { status: 201 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

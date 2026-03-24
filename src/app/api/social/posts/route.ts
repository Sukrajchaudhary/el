import { NextRequest, NextResponse } from "next/server";
import { validateRequest } from "@/lib/auth-verify";
import { createPost, getPostsByUser, type SocialPost } from "@/lib/dynamodb";
import { v4 as uuidv4 } from "uuid";

function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return unauthorizedResponse();
    }

    const requestedUserId = req.nextUrl.searchParams.get("userId");
    const userId = requestedUserId || auth.userId;

    if (!auth.isAdmin && userId !== auth.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const posts = await getPostsByUser(userId, auth.tenantId);
    return NextResponse.json({ posts }, { status: 200 });
  } catch (error) {
    console.error("[API] Get posts error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return unauthorizedResponse();
    }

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

    const created = await createPost(post);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("[API] Create post error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

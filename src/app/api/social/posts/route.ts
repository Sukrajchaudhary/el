import { NextRequest, NextResponse } from "next/server";
import { validateRequest } from "@/lib/auth-verify";
import { createPost, getPostsByUser, SocialPost } from "@/lib/dynamodb";
import { v4 as uuidv4 } from "uuid";

export async function GET(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = req.nextUrl.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ error: "userId query parameter is required" }, { status: 400 });
    }

    // Only allow users to fetch their own posts or public posts
    // For now, allow fetching any user's posts
    const posts = await getPostsByUser(userId);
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { content } = body;

    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json({ error: "content is required and cannot be empty" }, { status: 400 });
    }

    const post: SocialPost = {
      postId: uuidv4(),
      userId: auth.userId,
      content: content.trim(),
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

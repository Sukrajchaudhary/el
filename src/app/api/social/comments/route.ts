import { NextRequest, NextResponse } from "next/server";
import { validateRequest } from "@/lib/auth-verify";
import { addComment, getCommentsByPost, SocialComment } from "@/lib/dynamodb";
import { v4 as uuidv4 } from "uuid";

export async function GET(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const postId = req.nextUrl.searchParams.get("postId");

    if (!postId) {
      return NextResponse.json({ error: "postId query parameter is required" }, { status: 400 });
    }

    const comments = await getCommentsByPost(postId);
    return NextResponse.json({ comments }, { status: 200 });
  } catch (error) {
    console.error("[API] Get comments error:", error);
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
    const { postId, content } = body;

    if (!postId || typeof postId !== "string") {
      return NextResponse.json({ error: "postId is required" }, { status: 400 });
    }

    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json({ error: "content is required and cannot be empty" }, { status: 400 });
    }

    const comment: SocialComment = {
      commentId: uuidv4(),
      postId,
      userId: auth.userId,
      content: content.trim(),
      likesCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const created = await addComment(comment);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("[API] Create comment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

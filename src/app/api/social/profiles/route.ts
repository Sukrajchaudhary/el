import { NextRequest, NextResponse } from "next/server";
import { validateRequest } from "@/lib/auth-verify";
import type { SocialProfile } from "@/lib/dynamodb";

export async function GET(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { getSocialProfile } = await import("@/lib/dynamodb");

    const profile = await getSocialProfile(auth.userId, auth.tenantId);

    if (!profile) {
      // Return empty profile for new users
      return NextResponse.json(
        {
          tenantId: auth.tenantId,
          userId: auth.userId,
          email: auth.email,
          displayName: "",
          bio: "",
          avatar: "",
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        { status: 200 }
      );
    }

    return NextResponse.json(profile, { status: 200 });
  } catch (error) {
    console.error("[API] Get profile error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { createOrUpdateProfile } = await import("@/lib/dynamodb");

    const body = await req.json();
    const { displayName, bio, avatar } = body;

    if (!displayName || typeof displayName !== "string") {
      return NextResponse.json({ error: "displayName is required" }, { status: 400 });
    }

    const profile: SocialProfile = {
      tenantId: auth.tenantId,
      userId: auth.userId,
      email: auth.email,
      displayName,
      bio: bio || "",
      avatar: avatar || "",
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = await createOrUpdateProfile(profile);
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    console.error("[API] Update profile error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

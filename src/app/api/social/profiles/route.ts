import { NextRequest, NextResponse } from "next/server";
import type { SocialProfile } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";

async function getSocialProfileRecord(userId: string, tenantId: string): Promise<SocialProfile | null> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialProfile.get({ userId });
  throwOnClientErrors(errors, "getSocialProfile");
  const row = stripAmplifyModel(data as SocialProfile | null);
  if (!row || row.tenantId !== tenantId) {
    return null;
  }
  return row;
}

async function createOrUpdateProfileRecord(profile: SocialProfile): Promise<SocialProfile> {
  const client = getAmplifyDataClient();
  const existing = await client.models.SocialProfile.get({ userId: profile.userId });
  throwOnClientErrors(existing.errors, "getSocialProfile(createOrUpdate)");

  if (!existing.data) {
    const { data, errors } = await client.models.SocialProfile.create({
      tenantId: profile.tenantId,
      userId: profile.userId,
      email: profile.email,
      displayName: profile.displayName,
      bio: profile.bio ?? undefined,
      avatar: profile.avatar ?? undefined,
      followersCount: profile.followersCount,
      followingCount: profile.followingCount,
      postsCount: profile.postsCount,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    });
    throwOnClientErrors(errors, "createSocialProfile");
    return stripAmplifyModel(data as SocialProfile)!;
  }

  const { data, errors } = await client.models.SocialProfile.update({
    userId: profile.userId,
    tenantId: profile.tenantId,
    email: profile.email,
    displayName: profile.displayName,
    bio: profile.bio ?? undefined,
    avatar: profile.avatar ?? undefined,
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
    postsCount: profile.postsCount,
    updatedAt: profile.updatedAt,
  });
  throwOnClientErrors(errors, "updateSocialProfile");
  return stripAmplifyModel(data as SocialProfile)!;
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const profile = await getSocialProfileRecord(auth.userId, auth.tenantId);

      if (!profile) {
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
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function PUT(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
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

      const updated = await createOrUpdateProfileRecord(profile);
      return NextResponse.json(updated, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

import { NextRequest, NextResponse } from "next/server";
import { validateRequest } from "@/lib/auth-verify";
import type { SocialAccount, SocialPlatform } from "@/lib/dynamodb";
import { v4 as uuidv4 } from "uuid";
import { buildAccountSK, buildUserPK } from "@/lib/dynamodb/accounts";

const ALLOWED_PLATFORMS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];

function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === "string" && ALLOWED_PLATFORMS.includes(value as SocialPlatform);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { getSocialAccountsByUser } = await import("@/lib/dynamodb");

    const requestedUserId = req.nextUrl.searchParams.get("userId");
    const userId = requestedUserId || auth.userId;

    if (!auth.isAdmin && userId !== auth.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const accounts = await getSocialAccountsByUser(userId, auth.tenantId);
    return NextResponse.json({ accounts }, { status: 200 });
  } catch (error) {
    console.error("[API] Get accounts error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { createSocialAccount, createAuditLog } = await import("@/lib/dynamodb");

    const body = await req.json();
    const { platform, platformAccountId, accountName, accessTokenEncrypted, refreshTokenEncrypted, tokenExpiresAt, scopes } = body;

    if (!isSocialPlatform(platform)) {
      return NextResponse.json({ error: "platform is invalid" }, { status: 400 });
    }

    if (!platformAccountId || typeof platformAccountId !== "string") {
      return NextResponse.json({ error: "platformAccountId is required" }, { status: 400 });
    }

    if (!accountName || typeof accountName !== "string") {
      return NextResponse.json({ error: "accountName is required" }, { status: 400 });
    }

    if (!accessTokenEncrypted || typeof accessTokenEncrypted !== "string") {
      return NextResponse.json({ error: "accessTokenEncrypted is required" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const account: SocialAccount = {
      PK: buildUserPK(auth.userId),
      SK: buildAccountSK(platform, platformAccountId.trim()),
      tenantId: auth.tenantId,
      accountId: uuidv4(),
      userId: auth.userId,
      platform,
      platformAccountId: platformAccountId.trim(),
      accountName: accountName.trim(),
      scopes: Array.isArray(scopes) ? scopes.filter((item): item is string => typeof item === "string") : undefined,
      accessTokenEncrypted: accessTokenEncrypted.trim(),
      refreshTokenEncrypted: typeof refreshTokenEncrypted === "string" ? refreshTokenEncrypted.trim() : undefined,
      tokenType: "Bearer",
      tokenExpiresAt: typeof tokenExpiresAt === "string" ? tokenExpiresAt : undefined,
      tokenStatus: "active",
      isConnected: true,
      lastRefreshedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const created = await createSocialAccount(account);

    await createAuditLog({
      eventId: uuidv4(),
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: "social.account.create",
      resourceType: "account",
      resourceId: created.accountId,
      metadata: { platform: created.platform },
      createdAt: now,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("[API] Create account error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");

    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { disconnectSocialAccount, getSocialAccountById, createAuditLog } = await import("@/lib/dynamodb");
    const { decryptToken, revokeOAuthAccess } = await import("@/lib/social");

    const accountId = req.nextUrl.searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json({ error: "accountId is required" }, { status: 400 });
    }

    const existing = await getSocialAccountById(accountId, auth.tenantId);
    if (!existing) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    try {
      const accessToken = await decryptToken(existing.accessTokenEncrypted);
      await revokeOAuthAccess(existing.platform, accessToken);
    } catch (revokeError) {
      console.warn("[API] Token revoke warning:", revokeError);
    }

    const updated = await disconnectSocialAccount(accountId, auth.tenantId, new Date().toISOString());

    if (!updated) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    await createAuditLog({
      eventId: uuidv4(),
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: "social.account.disconnect",
      resourceType: "account",
      resourceId: updated.accountId,
      metadata: { platform: updated.platform },
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    console.error("[API] Disconnect account error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

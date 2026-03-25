import { NextRequest, NextResponse } from "next/server";
import type { SocialAccount, SocialPlatform } from "@/lib/data/model-types";
import { v4 as uuidv4 } from "uuid";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";
import { decryptToken, revokeOAuthAccess } from "@/lib/oauth";
import {
  buildAccountSK,
  buildUserPK,
  createSocialAccountRecord,
  disconnectSocialAccountRecord,
  getSocialAccountById,
  getSocialAccountsByUser,
} from "@/lib/data/social-account-repository";
import { createSocialAuditLogRecord } from "@/lib/data/social-audit-log";

const ALLOWED_PLATFORMS: SocialPlatform[] = ["facebook"];

function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === "string" && ALLOWED_PLATFORMS.includes(value as SocialPlatform);
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const requestedUserId = req.nextUrl.searchParams.get("userId");
      const userId = requestedUserId || auth.userId;

      if (!auth.isAdmin && userId !== auth.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const accounts = await getSocialAccountsByUser(userId, auth.tenantId);
      return NextResponse.json({ accounts }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function POST(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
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

      const created = await createSocialAccountRecord(account);

      await createSocialAuditLogRecord({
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
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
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

      const updated = await disconnectSocialAccountRecord(accountId, auth.tenantId, new Date().toISOString());

      if (!updated) {
        return NextResponse.json({ error: "Account not found" }, { status: 404 });
      }

      await createSocialAuditLogRecord({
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
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

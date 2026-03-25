import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { withServerApiKeyDataAuth } from "@/lib/api/with-social-data-auth";
import type { SocialAccount, SocialPlatform } from "@/lib/data/model-types";
import {
  buildAccountSK,
  buildUserPK,
  createSocialAccountRecord,
  getSocialAccountByPlatform,
  updateSocialAccountRecord,
} from "@/lib/data/social-account-repository";
import {
  encryptToken,
  exchangeOAuthCode,
  fetchPlatformProfile,
  SUPPORTED_SOCIAL_PLATFORMS,
  verifyOAuthState,
} from "@/lib/oauth";
import { resolveRedirectUri } from "@/lib/oauth/oauth-client";

function isSocialPlatform(value: string): value is SocialPlatform {
  return value === "facebook" && (SUPPORTED_SOCIAL_PLATFORMS as string[]).includes(value);
}

function computeExpiry(expiresIn?: number): string | undefined {
  if (!expiresIn || Number.isNaN(expiresIn)) {
    return undefined;
  }

  return new Date(Date.now() + expiresIn * 1000).toISOString();
}

function getDashboardRedirectBase(req: NextRequest): string {
  const configured = process.env.PUBLIC_APP_BASE_URL || process.env.NEXT_PUBLIC_APP_BASE_URL;
  const base = configured || req.nextUrl.origin;
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

function redirectWithStatus(req: NextRequest, status: "success" | "error", message: string): NextResponse {
  const base = getDashboardRedirectBase(req);
  const target = `${base}/?oauth=${status}&message=${encodeURIComponent(message)}`;
  return NextResponse.redirect(target);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform: platformParam } = await context.params;
    if (!isSocialPlatform(platformParam)) {
      return NextResponse.json({ error: "Unsupported social platform" }, { status: 400 });
    }

    const platform = platformParam as SocialPlatform;
    const code = req.nextUrl.searchParams.get("code") || "";
    const stateRaw = req.nextUrl.searchParams.get("state") || "";
    const oauthError = req.nextUrl.searchParams.get("error");

    if (oauthError) {
      return redirectWithStatus(req, "error", `${platform} authorization was denied`);
    }

    if (!code || !stateRaw) {
      return redirectWithStatus(req, "error", "Missing OAuth code or state");
    }

    const state = verifyOAuthState(stateRaw);
    if (state.platform !== platform) {
      return redirectWithStatus(req, "error", "OAuth state platform mismatch");
    }

    const redirectUri = resolveRedirectUri(platform, req.nextUrl.origin);
    const token = await exchangeOAuthCode({
      platform,
      code,
      redirectUri,
      codeVerifier: state.codeVerifier,
    });

    if (!token.accessToken) {
      return redirectWithStatus(req, "error", "Token exchange returned empty access token");
    }

    const profile = await fetchPlatformProfile(platform, token.accessToken);
    const now = new Date().toISOString();

    await withServerApiKeyDataAuth(async () => {
      const existing = await getSocialAccountByPlatform(state.userId, state.tenantId, platform, profile.platformAccountId);

      const nextAccount: SocialAccount = {
        PK: buildUserPK(state.userId),
        SK: buildAccountSK(platform, profile.platformAccountId),
        tenantId: state.tenantId,
        accountId: existing?.accountId || uuidv4(),
        userId: state.userId,
        platform,
        platformAccountId: profile.platformAccountId,
        accountName: profile.accountName,
        scopes: token.scope ? token.scope.split(/[\s,]+/).filter(Boolean) : existing?.scopes,
        accessTokenEncrypted: await encryptToken(token.accessToken),
        refreshTokenEncrypted: token.refreshToken ? await encryptToken(token.refreshToken) : existing?.refreshTokenEncrypted,
        tokenType: token.tokenType || existing?.tokenType,
        providerTokenId: token.providerTokenId || existing?.providerTokenId,
        tokenExpiresAt: computeExpiry(token.expiresIn) || existing?.tokenExpiresAt,
        refreshTokenExpiresAt: existing?.refreshTokenExpiresAt,
        tokenStatus: "active",
        isConnected: true,
        lastRefreshedAt: now,
        metadata: profile.metadata || existing?.metadata,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (existing) {
        await updateSocialAccountRecord(nextAccount);
      } else {
        await createSocialAccountRecord(nextAccount);
      }
    });

    return redirectWithStatus(req, "success", `${platform} account connected`);
  } catch (error) {
    console.error("[OAuth] Callback route error:", error);
    return redirectWithStatus(req, "error", "OAuth callback processing failed");
  }
}

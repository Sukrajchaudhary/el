import type { SocialAccount, SocialPlatform } from "@/lib/Schema";
import { getSocialAccountByPlatform, updateSocialAccount } from "@/lib/dynamodb";
import { decryptToken, encryptToken } from "@/lib/social/token-crypto";
import { refreshOAuthToken } from "@/lib/social/oauth-client";

const REFRESH_WINDOW_SECONDS = 5 * 60;

function isExpiringSoon(isoTimestamp?: string): boolean {
  if (!isoTimestamp) {
    return false;
  }

  const expiresAtMs = Date.parse(isoTimestamp);
  if (Number.isNaN(expiresAtMs)) {
    return false;
  }

  return expiresAtMs - Date.now() <= REFRESH_WINDOW_SECONDS * 1000;
}

function computeTokenExpiry(expiresIn?: number): string | undefined {
  if (!expiresIn || Number.isNaN(expiresIn)) {
    return undefined;
  }
  return new Date(Date.now() + expiresIn * 1000).toISOString();
}

export async function getValidPlatformAccessToken(params: {
  userId: string;
  tenantId: string;
  platform: SocialPlatform;
}): Promise<{ accessToken: string; account: SocialAccount }> {
  const { userId, tenantId, platform } = params;
  const account = await getSocialAccountByPlatform(userId, tenantId, platform);

  if (!account || !account.isConnected) {
    throw new Error(`No connected ${platform} account found for user`);
  }

  if (account.tokenStatus === "requires_reauth" || account.tokenStatus === "revoked") {
    throw new Error(`${platform} account requires re-authentication`);
  }

  if (isExpiringSoon(account.tokenExpiresAt)) {
    const refreshed = await refreshAccountToken(account).catch(async () => {
      const updated: SocialAccount = {
        ...account,
        tokenStatus: "requires_reauth",
        updatedAt: new Date().toISOString(),
      };
      await updateSocialAccount(updated);
      throw new Error(`${platform} token refresh failed. Re-authentication required.`);
    });

    return {
      accessToken: await decryptToken(refreshed.accessTokenEncrypted),
      account: refreshed,
    };
  }

  return {
    accessToken: await decryptToken(account.accessTokenEncrypted),
    account,
  };
}

export async function refreshAccountToken(account: SocialAccount): Promise<SocialAccount> {
  if (!account.refreshTokenEncrypted) {
    if (account.platform === "facebook" || account.platform === "instagram") {
      const marked: SocialAccount = {
        ...account,
        tokenStatus: "requires_reauth",
        updatedAt: new Date().toISOString(),
      };
      return updateSocialAccount(marked);
    }
    throw new Error(`Missing refresh token for ${account.platform}`);
  }

  const refreshToken = await decryptToken(account.refreshTokenEncrypted);
  const refreshed = await refreshOAuthToken({
    platform: account.platform,
    refreshToken,
  });

  if (!refreshed.accessToken) {
    throw new Error(`Refresh flow did not return access token for ${account.platform}`);
  }

  const now = new Date().toISOString();
  const updated: SocialAccount = {
    ...account,
    accessTokenEncrypted: await encryptToken(refreshed.accessToken),
    refreshTokenEncrypted: refreshed.refreshToken ? await encryptToken(refreshed.refreshToken) : account.refreshTokenEncrypted,
    tokenType: refreshed.tokenType || account.tokenType,
    tokenExpiresAt: computeTokenExpiry(refreshed.expiresIn) || account.tokenExpiresAt,
    tokenStatus: "active",
    lastRefreshedAt: now,
    updatedAt: now,
  };

  return updateSocialAccount(updated);
}

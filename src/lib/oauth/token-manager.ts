import type { SocialAccount, SocialPlatform } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { decryptToken, encryptToken } from "./token-crypto";
import { refreshOAuthToken } from "./oauth-client";

const REFRESH_WINDOW_SECONDS = 5 * 60;

function buildUserPK(userId: string): string {
  return `USER#${userId}`;
}

function mapAccount(item: SocialAccount | null | undefined): SocialAccount {
  return stripAmplifyModel(item as SocialAccount)!;
}

async function listAccountsByPk(pk: string): Promise<SocialAccount[]> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAccount.listSocialAccountByPK({ PK: pk }, { limit: 100 });
  throwOnClientErrors(errors, "listSocialAccountByPK");
  return (data ?? []).filter((r): r is NonNullable<typeof r> => r != null).map((r) => mapAccount(r as SocialAccount));
}

async function getSocialAccountByPlatform(
  userId: string,
  tenantId: string,
  platform: SocialPlatform,
  platformAccountId?: string
): Promise<SocialAccount | null> {
  const rows = await listAccountsByPk(buildUserPK(userId));
  const scoped = rows.filter((a) => a.tenantId === tenantId && a.platform === platform);
  const match = platformAccountId
    ? scoped.find((a) => a.platformAccountId === platformAccountId)
    : scoped.find((a) => a.isConnected === true);
  return match ?? null;
}

async function updateSocialAccount(account: SocialAccount): Promise<SocialAccount> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAccount.update({
    accountId: account.accountId,
    PK: account.PK,
    SK: account.SK,
    tenantId: account.tenantId,
    userId: account.userId,
    platform: account.platform,
    platformAccountId: account.platformAccountId,
    accountName: account.accountName,
    accountType: account.accountType ?? undefined,
    scopes: account.scopes ?? undefined,
    accessTokenEncrypted: account.accessTokenEncrypted,
    refreshTokenEncrypted: account.refreshTokenEncrypted ?? undefined,
    tokenType: account.tokenType ?? undefined,
    providerTokenId: account.providerTokenId ?? undefined,
    tokenExpiresAt: account.tokenExpiresAt ?? undefined,
    refreshTokenExpiresAt: account.refreshTokenExpiresAt ?? undefined,
    tokenStatus: account.tokenStatus,
    isConnected: account.isConnected,
    lastRefreshedAt: account.lastRefreshedAt ?? undefined,
    disconnectedAt: account.disconnectedAt ?? undefined,
    metadata: account.metadata ?? undefined,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  });
  throwOnClientErrors(errors, "updateSocialAccount");
  return mapAccount(data as SocialAccount);
}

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

  if (isExpiringSoon(account.tokenExpiresAt == null ? undefined : account.tokenExpiresAt)) {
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

import type { SocialAccount, SocialPlatform } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";

export function buildUserPK(userId: string): string {
  return `USER#${userId}`;
}

export function buildAccountSK(platform: SocialPlatform, platformAccountId: string): string {
  return `ACCOUNT#${platform}#${platformAccountId}`;
}

function mapAccount(item: SocialAccount | null | undefined): SocialAccount {
  return stripAmplifyModel(item as SocialAccount)!;
}

export async function listSocialAccountsByPk(pk: string): Promise<SocialAccount[]> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAccount.listSocialAccountByPK({ PK: pk }, { limit: 100 });
  throwOnClientErrors(errors, "listSocialAccountByPK");
  return (data ?? []).filter((r): r is NonNullable<typeof r> => r != null).map((r) => mapAccount(r as SocialAccount));
}

export async function getSocialAccountById(accountId: string, tenantId: string): Promise<SocialAccount | null> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAccount.get({ accountId });
  throwOnClientErrors(errors, "getSocialAccount");
  const row = data as SocialAccount | null | undefined;
  if (!row || row.tenantId !== tenantId) {
    return null;
  }
  return mapAccount(row);
}

export async function getSocialAccountsByUser(userId: string, tenantId: string): Promise<SocialAccount[]> {
  const rows = await listSocialAccountsByPk(buildUserPK(userId));
  return rows.filter((a) => a.tenantId === tenantId && a.isConnected === true);
}

export async function getSocialAccountByPlatform(
  userId: string,
  tenantId: string,
  platform: SocialPlatform,
  platformAccountId?: string
): Promise<SocialAccount | null> {
  const rows = await listSocialAccountsByPk(buildUserPK(userId));
  const scoped = rows.filter((a) => a.tenantId === tenantId && a.platform === platform);
  const match = platformAccountId
    ? scoped.find((a) => a.platformAccountId === platformAccountId)
    : scoped.find((a) => a.isConnected === true);
  return match ?? null;
}

export async function createSocialAccountRecord(account: SocialAccount): Promise<SocialAccount> {
  const client = getAmplifyDataClient();
  const normalized: SocialAccount = {
    ...account,
    PK: account.PK || buildUserPK(account.userId),
    SK: account.SK || buildAccountSK(account.platform, account.platformAccountId),
  };

  const { data, errors } = await client.models.SocialAccount.create({
    PK: normalized.PK,
    SK: normalized.SK,
    tenantId: normalized.tenantId,
    accountId: normalized.accountId,
    userId: normalized.userId,
    platform: normalized.platform,
    platformAccountId: normalized.platformAccountId,
    accountName: normalized.accountName,
    accountType: normalized.accountType ?? undefined,
    scopes: normalized.scopes ?? undefined,
    accessTokenEncrypted: normalized.accessTokenEncrypted,
    refreshTokenEncrypted: normalized.refreshTokenEncrypted ?? undefined,
    tokenType: normalized.tokenType ?? undefined,
    providerTokenId: normalized.providerTokenId ?? undefined,
    tokenExpiresAt: normalized.tokenExpiresAt ?? undefined,
    refreshTokenExpiresAt: normalized.refreshTokenExpiresAt ?? undefined,
    tokenStatus: normalized.tokenStatus,
    isConnected: normalized.isConnected,
    lastRefreshedAt: normalized.lastRefreshedAt ?? undefined,
    disconnectedAt: normalized.disconnectedAt ?? undefined,
    metadata: normalized.metadata ?? undefined,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  });
  throwOnClientErrors(errors, "createSocialAccount");
  return mapAccount(data as SocialAccount);
}

export async function updateSocialAccountRecord(account: SocialAccount): Promise<SocialAccount> {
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

export async function disconnectSocialAccountRecord(
  accountId: string,
  tenantId: string,
  disconnectedAt: string
): Promise<SocialAccount | null> {
  const existing = await getSocialAccountById(accountId, tenantId);
  if (!existing) {
    return null;
  }

  const updated: SocialAccount = {
    ...existing,
    isConnected: false,
    tokenStatus: "revoked",
    disconnectedAt,
    updatedAt: disconnectedAt,
  };

  return updateSocialAccountRecord(updated);
}

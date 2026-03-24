import { tables, type SocialAccount, type SocialPlatform } from "@/lib/Schema";
import { dbPut, queryTenantAware } from "@/lib/dynamodb/generic";

function buildUserPK(userId: string): string {
  return `USER#${userId}`;
}

function buildAccountSK(platform: SocialPlatform, platformAccountId: string): string {
  return `ACCOUNT#${platform}#${platformAccountId}`;
}

export async function createSocialAccount(account: SocialAccount): Promise<SocialAccount> {
  const normalized: SocialAccount = {
    ...account,
    PK: account.PK || buildUserPK(account.userId),
    SK: account.SK || buildAccountSK(account.platform, account.platformAccountId),
  };

  return dbPut(tables.socialAccounts, normalized);
}

export async function getSocialAccountById(accountId: string, tenantId: string): Promise<SocialAccount | null> {
  const matches = await queryTenantAware<SocialAccount>(
    tables.socialAccounts,
    "accountId = :accountId",
    { ":accountId": accountId },
    tenantId,
    { indexName: "accountIdIndex", limit: 1 }
  );

  return matches[0] || null;
}

export async function getSocialAccountsByUser(userId: string, tenantId: string): Promise<SocialAccount[]> {
  return queryTenantAware<SocialAccount>(
    tables.socialAccounts,
    "PK = :pk",
    { ":pk": buildUserPK(userId), ":isConnected": true },
    tenantId,
    { filterExpression: "isConnected = :isConnected" }
  );
}

export async function getSocialAccountByPlatform(
  userId: string,
  tenantId: string,
  platform: SocialPlatform,
  platformAccountId?: string
): Promise<SocialAccount | null> {
  const accounts = await queryTenantAware<SocialAccount>(
    tables.socialAccounts,
    "PK = :pk",
    platformAccountId
      ? { ":pk": buildUserPK(userId), ":platform": platform, ":platformAccountId": platformAccountId }
      : { ":pk": buildUserPK(userId), ":platform": platform, ":isConnected": true },
    tenantId,
    {
      filterExpression: platformAccountId
        ? "platform = :platform AND platformAccountId = :platformAccountId"
        : "platform = :platform AND isConnected = :isConnected",
      limit: 1,
    }
  );

  return accounts[0] || null;
}

export async function updateSocialAccount(account: SocialAccount): Promise<SocialAccount> {
  return dbPut(tables.socialAccounts, account);
}

export async function disconnectSocialAccount(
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

  return dbPut(tables.socialAccounts, updated);
}

export { buildUserPK, buildAccountSK };

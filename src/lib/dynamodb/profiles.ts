import { tables, type SocialProfile } from "@/lib/Schema";
import { dbPut, getTenantAware } from "@/lib/dynamodb/generic";

export async function getSocialProfile(userId: string, tenantId: string): Promise<SocialProfile | null> {
  return getTenantAware<SocialProfile>(tables.socialProfiles, { userId }, tenantId);
}

export async function createOrUpdateProfile(profile: SocialProfile): Promise<SocialProfile> {
  return dbPut(tables.socialProfiles, profile);
}

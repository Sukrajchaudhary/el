import type { SocialAuditLog, SocialAuditLogCreate } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";

export async function createSocialAuditLogRecord(event: SocialAuditLogCreate): Promise<SocialAuditLog> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialAuditLog.create({
    eventId: event.eventId,
    tenantId: event.tenantId,
    actorUserId: event.actorUserId,
    action: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    metadata: event.metadata ?? undefined,
    ipAddress: event.ipAddress ?? undefined,
    userAgent: event.userAgent ?? undefined,
    createdAt: event.createdAt,
  });

  throwOnClientErrors(errors, "createSocialAuditLog");
  return stripAmplifyModel(data as SocialAuditLog)!;
}

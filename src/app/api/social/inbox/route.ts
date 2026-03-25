import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import type {
  SocialInboxItem,
  SocialInboxItemStatus,
  SocialPlatform,
} from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";
import { createSocialAuditLogRecord } from "@/lib/data/social-audit-log";

const ALLOWED_STATUSES: SocialInboxItemStatus[] = ["unread", "read", "replied"];
const ALLOWED_PLATFORMS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];
const ALLOWED_TYPES: Array<SocialInboxItem["itemType"]> = ["comment", "reply", "message"];

async function getInboxItemsByTenant(
  tenantId: string,
  options?: { status?: SocialInboxItemStatus; limit?: number }
): Promise<SocialInboxItem[]> {
  const client = getAmplifyDataClient();
  const limit = options?.limit ?? 500;

  if (options?.status) {
    const { data, errors } = await client.models.SocialInboxItem.listSocialInboxItemByTenantIdAndStatus(
      { tenantId, status: { eq: options.status } },
      { limit }
    );
    throwOnClientErrors(errors, "listSocialInboxItemByTenantIdAndStatus");
    return (data ?? [])
      .filter((r): r is NonNullable<typeof r> => r != null)
      .map((r) => stripAmplifyModel(r as SocialInboxItem)!);
  }

  const { data, errors } = await client.models.SocialInboxItem.listSocialInboxItemByTenantIdAndStatus(
    { tenantId },
    { limit }
  );
  throwOnClientErrors(errors, "listSocialInboxItemByTenantIdAndStatus(tenantOnly)");
  return (data ?? [])
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map((r) => stripAmplifyModel(r as SocialInboxItem)!);
}

async function createInboxItemRecord(item: SocialInboxItem): Promise<SocialInboxItem> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialInboxItem.create({
    inboxItemId: item.inboxItemId,
    tenantId: item.tenantId,
    platform: item.platform,
    accountId: item.accountId,
    externalItemId: item.externalItemId,
    externalPostId: item.externalPostId ?? undefined,
    itemType: item.itemType,
    authorName: item.authorName ?? undefined,
    authorId: item.authorId ?? undefined,
    content: item.content,
    status: item.status,
    receivedAt: item.receivedAt,
    repliedAt: item.repliedAt ?? undefined,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  });
  throwOnClientErrors(errors, "createSocialInboxItem");
  return stripAmplifyModel(data as SocialInboxItem)!;
}

async function updateInboxItemStatusRecord(
  inboxItemId: string,
  tenantId: string,
  status: SocialInboxItemStatus
): Promise<SocialInboxItem | null> {
  const client = getAmplifyDataClient();
  const existingRes = await client.models.SocialInboxItem.get({ inboxItemId });
  throwOnClientErrors(existingRes.errors, "getSocialInboxItem");
  const existing = existingRes.data as SocialInboxItem | null | undefined;
  if (!existing || existing.tenantId !== tenantId) {
    return null;
  }

  const now = new Date().toISOString();
  const { data, errors } = await client.models.SocialInboxItem.update({
    inboxItemId,
    tenantId: existing.tenantId,
    platform: existing.platform,
    accountId: existing.accountId,
    externalItemId: existing.externalItemId,
    externalPostId: existing.externalPostId ?? undefined,
    itemType: existing.itemType,
    authorName: existing.authorName ?? undefined,
    authorId: existing.authorId ?? undefined,
    content: existing.content,
    status,
    receivedAt: existing.receivedAt,
    repliedAt: status === "replied" ? now : existing.repliedAt,
    createdAt: existing.createdAt,
    updatedAt: now,
  });
  throwOnClientErrors(errors, "updateSocialInboxItem");
  return stripAmplifyModel(data as SocialInboxItem)!;
}

function parseLimit(raw: string | null): number | undefined {
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.min(Math.floor(value), 100);
}

function parseStatusQuery(raw: string | null): SocialInboxItemStatus | undefined {
  if (!raw) {
    return undefined;
  }
  if ((ALLOWED_STATUSES as string[]).includes(raw)) {
    return raw as SocialInboxItemStatus;
  }
  return undefined;
}

export async function GET(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const status = parseStatusQuery(req.nextUrl.searchParams.get("status"));
      const limit = parseLimit(req.nextUrl.searchParams.get("limit"));

      const items = await getInboxItemsByTenant(auth.tenantId, { status, limit });

      return NextResponse.json({ items }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function POST(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const body = await req.json();
      const {
        platform,
        accountId,
        externalItemId,
        externalPostId,
        itemType,
        authorName,
        authorId,
        content,
        status,
        receivedAt,
      } = body;

      if (!platform || typeof platform !== "string" || !ALLOWED_PLATFORMS.includes(platform as SocialPlatform)) {
        return NextResponse.json({ error: "platform is invalid" }, { status: 400 });
      }

      if (!accountId || typeof accountId !== "string") {
        return NextResponse.json({ error: "accountId is required" }, { status: 400 });
      }

      if (!externalItemId || typeof externalItemId !== "string") {
        return NextResponse.json({ error: "externalItemId is required" }, { status: 400 });
      }

      if (!itemType || typeof itemType !== "string" || !ALLOWED_TYPES.includes(itemType as SocialInboxItem["itemType"])) {
        return NextResponse.json({ error: "itemType is invalid" }, { status: 400 });
      }

      if (!content || typeof content !== "string" || content.trim().length === 0) {
        return NextResponse.json({ error: "content is required" }, { status: 400 });
      }

      const now = new Date().toISOString();
      const nextStatus: SocialInboxItemStatus =
        typeof status === "string" && (ALLOWED_STATUSES as string[]).includes(status)
          ? (status as SocialInboxItemStatus)
          : "unread";

      const item: SocialInboxItem = {
        inboxItemId: uuidv4(),
        tenantId: auth.tenantId,
        platform: platform as SocialPlatform,
        accountId: accountId.trim(),
        externalItemId: externalItemId.trim(),
        externalPostId: typeof externalPostId === "string" ? externalPostId.trim() : undefined,
        itemType: itemType as SocialInboxItem["itemType"],
        authorName: typeof authorName === "string" ? authorName.trim() : undefined,
        authorId: typeof authorId === "string" ? authorId.trim() : undefined,
        content: content.trim(),
        status: nextStatus,
        receivedAt: typeof receivedAt === "string" ? receivedAt : now,
        createdAt: now,
        updatedAt: now,
      };

      const created = await createInboxItemRecord(item);

      await createSocialAuditLogRecord({
        eventId: uuidv4(),
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: "inbox.item.create",
        resourceType: "inbox",
        resourceId: created.inboxItemId,
        metadata: {
          platform: created.platform,
          itemType: created.itemType,
        },
        createdAt: now,
      });

      return NextResponse.json(created, { status: 201 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const body = await req.json();
      const { inboxItemId, status } = body;

      if (!inboxItemId || typeof inboxItemId !== "string") {
        return NextResponse.json({ error: "inboxItemId is required" }, { status: 400 });
      }

      if (!status || typeof status !== "string" || !(ALLOWED_STATUSES as string[]).includes(status)) {
        return NextResponse.json({ error: "status is invalid" }, { status: 400 });
      }

      const updated = await updateInboxItemStatusRecord(inboxItemId, auth.tenantId, status as SocialInboxItemStatus);
      if (!updated) {
        return NextResponse.json({ error: "Inbox item not found" }, { status: 404 });
      }

      await createSocialAuditLogRecord({
        eventId: uuidv4(),
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        action: "inbox.item.status.update",
        resourceType: "inbox",
        resourceId: updated.inboxItemId,
        metadata: { status: updated.status },
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json(updated, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

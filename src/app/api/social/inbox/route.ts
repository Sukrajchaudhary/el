import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { validateRequest } from "@/lib/auth-verify";
import type { SocialInboxItem, SocialInboxItemStatus, SocialPlatform } from "@/lib/dynamodb";

const ALLOWED_STATUSES: SocialInboxItemStatus[] = ["unread", "read", "replied"];
const ALLOWED_PLATFORMS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "x", "tiktok", "youtube"];
const ALLOWED_TYPES: Array<SocialInboxItem["itemType"]> = ["comment", "reply", "message"];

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

function parseStatus(raw: string | null): SocialInboxItemStatus | undefined {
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
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const status = parseStatus(req.nextUrl.searchParams.get("status"));
    const limit = parseLimit(req.nextUrl.searchParams.get("limit"));

    const { getInboxItemsByTenant } = await import("@/lib/dynamodb");
    const items = await getInboxItemsByTenant(auth.tenantId, { status, limit });

    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    console.error("[API] Get inbox items error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { createInboxItem, createAuditLog } = await import("@/lib/dynamodb");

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

    const created = await createInboxItem(item);

    await createAuditLog({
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
  } catch (error) {
    console.error("[API] Create inbox item error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { updateInboxItemStatus, createAuditLog } = await import("@/lib/dynamodb");

    const body = await req.json();
    const { inboxItemId, status } = body;

    if (!inboxItemId || typeof inboxItemId !== "string") {
      return NextResponse.json({ error: "inboxItemId is required" }, { status: 400 });
    }

    if (!status || typeof status !== "string" || !(ALLOWED_STATUSES as string[]).includes(status)) {
      return NextResponse.json({ error: "status is invalid" }, { status: 400 });
    }

    const updated = await updateInboxItemStatus(inboxItemId, auth.tenantId, status as SocialInboxItemStatus);
    if (!updated) {
      return NextResponse.json({ error: "Inbox item not found" }, { status: 404 });
    }

    await createAuditLog({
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
  } catch (error) {
    console.error("[API] Update inbox item status error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

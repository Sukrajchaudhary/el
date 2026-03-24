import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { validateRequest } from "@/lib/auth-verify";
import type { SocialMediaAsset, SocialMediaAssetStatus } from "@/lib/dynamodb";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
]);

const ALLOWED_STATUSES: SocialMediaAssetStatus[] = ["uploaded", "processed", "failed", "archived"];

function parseStatus(value: string | null): SocialMediaAssetStatus | undefined {
  if (!value) {
    return undefined;
  }
  if ((ALLOWED_STATUSES as string[]).includes(value)) {
    return value as SocialMediaAssetStatus;
  }
  return undefined;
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

export async function GET(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const status = parseStatus(req.nextUrl.searchParams.get("status"));
    const userId = req.nextUrl.searchParams.get("userId") || auth.userId;
    const limit = parseLimit(req.nextUrl.searchParams.get("limit"));

    const { getSocialMediaAssetsByUser, listTenantSocialMediaAssets } = await import("@/lib/dynamodb");

    const assets = auth.isAdmin && userId === "all"
      ? await listTenantSocialMediaAssets(auth.tenantId, { status, limit })
      : await getSocialMediaAssetsByUser(userId, auth.tenantId, { status, limit });

    if (!auth.isAdmin && userId !== auth.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ assets }, { status: 200 });
  } catch (error) {
    console.error("[API] Get media assets error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { createSocialMediaAsset, createAuditLog } = await import("@/lib/dynamodb");

    const body = await req.json();
    const {
      fileName,
      mimeType,
      fileSizeBytes,
      width,
      height,
      durationSeconds,
      checksumSha256,
      s3KeyOriginal,
      s3KeyDerived,
      status,
      processingError,
      tags,
    } = body;

    if (!fileName || typeof fileName !== "string") {
      return NextResponse.json({ error: "fileName is required" }, { status: 400 });
    }

    if (!mimeType || typeof mimeType !== "string" || !ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ error: "mimeType is invalid or unsupported" }, { status: 400 });
    }

    if (!Number.isFinite(fileSizeBytes) || Number(fileSizeBytes) <= 0) {
      return NextResponse.json({ error: "fileSizeBytes must be a positive number" }, { status: 400 });
    }

    if (!s3KeyOriginal || typeof s3KeyOriginal !== "string") {
      return NextResponse.json({ error: "s3KeyOriginal is required" }, { status: 400 });
    }

    const parsedStatus: SocialMediaAssetStatus =
      typeof status === "string" && (ALLOWED_STATUSES as string[]).includes(status)
        ? (status as SocialMediaAssetStatus)
        : "uploaded";

    const now = new Date().toISOString();
    const asset: SocialMediaAsset = {
      tenantId: auth.tenantId,
      mediaAssetId: uuidv4(),
      ownerUserId: auth.userId,
      fileName: fileName.trim(),
      mimeType,
      fileSizeBytes: Number(fileSizeBytes),
      width: Number.isFinite(width) ? Number(width) : undefined,
      height: Number.isFinite(height) ? Number(height) : undefined,
      durationSeconds: Number.isFinite(durationSeconds) ? Number(durationSeconds) : undefined,
      checksumSha256: typeof checksumSha256 === "string" ? checksumSha256.trim() : undefined,
      s3KeyOriginal: s3KeyOriginal.trim(),
      s3KeyDerived: typeof s3KeyDerived === "string" ? s3KeyDerived.trim() : undefined,
      status: parsedStatus,
      processingError: typeof processingError === "string" ? processingError.trim() : undefined,
      tags: Array.isArray(tags) ? tags.filter((item): item is string => typeof item === "string") : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const created = await createSocialMediaAsset(asset);

    await createAuditLog({
      eventId: uuidv4(),
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      action: "media.asset.create",
      resourceType: "media",
      resourceId: created.mediaAssetId,
      metadata: { mimeType: created.mimeType, status: created.status },
      createdAt: now,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("[API] Create media asset error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

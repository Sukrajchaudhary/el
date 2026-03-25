import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import type { SocialMediaAsset, SocialMediaAssetStatus } from "@/lib/data/model-types";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/data/amplify-data";
import { jsonError, withAuthenticatedDataAuth } from "@/lib/api/with-social-data-auth";
import { createSocialAuditLogRecord } from "@/lib/data/social-audit-log";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
]);

const ALLOWED_STATUSES: SocialMediaAssetStatus[] = ["uploaded", "processed", "failed", "archived"];

async function createSocialMediaAssetRecord(asset: SocialMediaAsset): Promise<SocialMediaAsset> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialMediaAsset.create({
    tenantId: asset.tenantId,
    mediaAssetId: asset.mediaAssetId,
    ownerUserId: asset.ownerUserId,
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    fileSizeBytes: asset.fileSizeBytes,
    width: asset.width ?? undefined,
    height: asset.height ?? undefined,
    durationSeconds: asset.durationSeconds ?? undefined,
    checksumSha256: asset.checksumSha256 ?? undefined,
    s3KeyOriginal: asset.s3KeyOriginal,
    s3KeyDerived: asset.s3KeyDerived ?? undefined,
    status: asset.status,
    processingError: asset.processingError ?? undefined,
    tags: asset.tags ?? undefined,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  });
  throwOnClientErrors(errors, "createSocialMediaAsset");
  return stripAmplifyModel(data as SocialMediaAsset)!;
}

async function getSocialMediaAssetsByUserRecords(
  ownerUserId: string,
  tenantId: string,
  options?: { status?: SocialMediaAssetStatus; limit?: number }
): Promise<SocialMediaAsset[]> {
  const client = getAmplifyDataClient();
  const { data, errors } = await client.models.SocialMediaAsset.listSocialMediaAssetByOwnerUserId(
    { ownerUserId },
    { limit: options?.limit ?? 500 }
  );
  throwOnClientErrors(errors, "listSocialMediaAssetByOwnerUserId");
  let rows = (data ?? []).filter((a): a is NonNullable<typeof a> => a != null && a.tenantId === tenantId);
  if (options?.status) {
    rows = rows.filter((a) => a.status === options.status);
  }
  return rows.map((a) => stripAmplifyModel(a as SocialMediaAsset)!);
}

async function listTenantSocialMediaAssetsRecords(
  tenantId: string,
  options?: { status?: SocialMediaAssetStatus; limit?: number }
): Promise<SocialMediaAsset[]> {
  const client = getAmplifyDataClient();
  const limit = options?.limit ?? 500;

  if (options?.status) {
    const { data, errors } = await client.models.SocialMediaAsset.listSocialMediaAssetByTenantIdAndStatus(
      { tenantId, status: { eq: options.status } },
      { limit }
    );
    throwOnClientErrors(errors, "listSocialMediaAssetByTenantIdAndStatus");
    return (data ?? [])
      .filter((a): a is NonNullable<typeof a> => a != null)
      .map((a) => stripAmplifyModel(a as SocialMediaAsset)!);
  }

  const { data, errors } = await client.models.SocialMediaAsset.listSocialMediaAssetByTenantIdAndCreatedAt(
    { tenantId },
    { limit }
  );
  throwOnClientErrors(errors, "listSocialMediaAssetByTenantIdAndCreatedAt");
  return (data ?? [])
    .filter((a): a is NonNullable<typeof a> => a != null)
    .map((a) => stripAmplifyModel(a as SocialMediaAsset)!);
}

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
    return await withAuthenticatedDataAuth(req, async (auth) => {
      const status = parseStatus(req.nextUrl.searchParams.get("status"));
      const userId = req.nextUrl.searchParams.get("userId") || auth.userId;
      const limit = parseLimit(req.nextUrl.searchParams.get("limit"));

      if (!auth.isAdmin && userId !== auth.userId && userId !== "all") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const assets =
        auth.isAdmin && userId === "all"
          ? await listTenantSocialMediaAssetsRecords(auth.tenantId, { status, limit })
          : await getSocialMediaAssetsByUserRecords(userId, auth.tenantId, { status, limit });

      return NextResponse.json({ assets }, { status: 200 });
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

      const created = await createSocialMediaAssetRecord(asset);

      await createSocialAuditLogRecord({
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
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

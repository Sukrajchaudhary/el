import { createRemoteJWKSet, jwtVerify } from "jose";

const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID || "";
const region = process.env.AWS_REGION || "us-east-1";
const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
const jwksUrl = `${issuer}/.well-known/jwks.json`;
const JWT_VERIFY_TIMEOUT_MS = 10000;
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getAllowedClientIds(): string[] {
  const primary = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID || "";
  const extra = process.env.COGNITO_ALLOWED_CLIENT_IDS || "";

  return Array.from(
    new Set(
      [primary, ...extra.split(",")]
        .map((value) => value.trim())
        .filter((value) => value.length > 0)
    )
  );
}

function isAllowedClient(payload: VerifiedToken): boolean {
  const allowed = getAllowedClientIds();
  // In production, require at least one allowed client id to avoid accepting any app client in the pool.
  if (allowed.length === 0) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[Auth] No allowed Cognito client IDs configured. Set NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID and/or COGNITO_ALLOWED_CLIENT_IDS."
      );
      return false;
    }
    // Keep development fallback behavior to avoid local lockouts.
    return true;
  }

  const aud = readStringClaim(payload.aud);
  const clientId = readStringClaim(payload.client_id);
  return (aud.length > 0 && allowed.includes(aud)) || (clientId.length > 0 && allowed.includes(clientId));
}

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(jwksUrl), {
      timeoutDuration: 8000,
    });
  }
  return jwks;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function decodeJwtPayloadWithoutVerify(token: string): VerifiedToken | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  try {
    const payloadJson = Buffer.from(parts[1], "base64url").toString("utf8");
    const payload = JSON.parse(payloadJson) as VerifiedToken;
    return payload;
  } catch {
    return null;
  }
}

export type VerifiedToken = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  ["cognito:username"]?: string;
  ["cognito:groups"]?: string[];
  ["custom:tenant_id"]?: string;
  ["custom:tenantId"]?: string;
  ["custom:client_id"]?: string;
  ["custom:clientId"]?: string;
  tenant_id?: string;
  tenantId?: string;
  aud?: string;
  client_id?: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
};

// Safely reads optional string claims and normalizes whitespace.
function readStringClaim(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Extracts Cognito groups from token payload and keeps only valid string entries.
function getGroups(payload: VerifiedToken): string[] {
  const raw = payload["cognito:groups"];
  if (Array.isArray(raw)) {
    return raw.filter((entry): entry is string => typeof entry === "string");
  }
  return [];
}

// Returns the first group identifier that represents a client scope.
export function resolveClientGroupId(groups: string[]): string {
  for (const group of groups) {
    const normalized = group.trim();
    if (normalized.toLowerCase().startsWith("client:")) {
      return normalized;
    }
    if (normalized.toLowerCase().startsWith("client-")) {
      return normalized;
    }
  }
  return "";
}

// Resolves tenant ID from direct claims first, then from tenant/client group prefixes.
function resolveTenantId(payload: VerifiedToken, groups: string[]): string {
  const directTenantId =
    readStringClaim(payload["custom:tenant_id"]) ||
    readStringClaim(payload["custom:tenantId"]) ||
    readStringClaim(payload.tenant_id) ||
    readStringClaim(payload.tenantId) ||
    readStringClaim(payload["custom:client_id"]) ||
    readStringClaim(payload["custom:clientId"]) ||
    readStringClaim(payload.client_id) ||
    readStringClaim(payload.aud);

  if (directTenantId) {
    return directTenantId;
  }

  for (const group of groups) {
    const normalized = group.trim();
    if (normalized.startsWith("tenant:")) return normalized.slice("tenant:".length);
    if (normalized.startsWith("tenant-")) return normalized.slice("tenant-".length);
    if (normalized.startsWith("client:")) return normalized.slice("client:".length);
    if (normalized.startsWith("client-")) return normalized.slice("client-".length);
  }

  // Optional non-production escape hatch for local environments.
  if (process.env.NODE_ENV !== "production") {
    const fallbackTenantId =
      process.env.SOCIAL_DEFAULT_TENANT_ID?.trim() || process.env.SOCIAL_DEV_TENANT_ID?.trim() || "";
    if (fallbackTenantId) {
      return fallbackTenantId;
    }
  }

  return "";
}

// Verifies JWT signature and issuer using Cognito JWKS, then returns decoded claims.
export async function verifyToken(token: string): Promise<VerifiedToken | null> {
  try {
    const decoded = await withTimeout(
      jwtVerify(token, getJwks(), { issuer }),
      JWT_VERIFY_TIMEOUT_MS,
      `JWT verification timeout after ${JWT_VERIFY_TIMEOUT_MS}ms`
    );
    return decoded.payload as unknown as VerifiedToken;
  } catch (error) {
    // Local development fallback: allow claim decoding when remote JWKS verification is unavailable.
    if (process.env.NODE_ENV !== "production") {
      const decoded = decodeJwtPayloadWithoutVerify(token);
      if (decoded) {
        console.warn("[Auth] Falling back to non-verified JWT decode in non-production mode.");
        return decoded;
      }
    }

    console.error("[Auth] Token verification failed:", error);
    return null;
  }
}

// Parses Bearer token from Authorization header.
export function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.slice(7);
}

// Validates request auth header and returns normalized identity + tenant context for APIs.
export async function validateRequest(
  authHeader: string | undefined
): Promise<
  | { valid: false }
  | {
      valid: true;
      /** Raw Cognito JWT from the Authorization header (use as AppSync userPool auth token). */
      jwt: string;
      userId: string;
      email: string;
      tenantId: string;
      groups: string[];
      clientGroupId: string;
      isAdmin: boolean;
    }
> {
  const token = extractTokenFromHeader(authHeader);
  if (!token) {
    return { valid: false };
  }

  try {
    const payload = await verifyToken(token);
    if (!payload) {
      return { valid: false };
    }

    if (!isAllowedClient(payload)) {
      return { valid: false };
    }

    const userId = payload.sub;
    const emailFromToken =
      typeof payload.email === "string"
        ? payload.email
        : typeof payload["cognito:username"] === "string"
        ? payload["cognito:username"]
        : "";

    // Some Cognito tokens (e.g. access tokens) may not contain `email`.
    // We still want to authorize requests based on `sub` / `userId`.
    if (!userId) {
      return { valid: false };
    }

    const groups = getGroups(payload);
    const clientGroupId = resolveClientGroupId(groups);
    const tenantId = resolveTenantId(payload, groups);
    if (!tenantId) {
      return { valid: false };
    }

    const isAdmin = groups.some((group) => group.toLowerCase() === "admin");

    return {
      valid: true,
      jwt: token,
      userId,
      email: emailFromToken,
      tenantId,
      groups,
      clientGroupId,
      isAdmin,
    };
  } catch (error) {
    console.error("[Auth] Request validation error:", error);
    return { valid: false };
  }
}

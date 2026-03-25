import crypto from "crypto";
import type { SocialPlatform } from "@/lib/data/model-types";

export type OAuthStatePayload = {
  platform: SocialPlatform;
  userId: string;
  tenantId: string;
  nonce: string;
  issuedAt: number;
  codeVerifier?: string;
};

const DEFAULT_STATE_TTL_SECONDS = 10 * 60;
let warnedAboutDevFallback = false;

function getOAuthStateSecret(): string {
  const secret = process.env.OAUTH_STATE_SECRET?.trim();
  if (secret) {
    return secret;
  }

  if (process.env.NODE_ENV !== "production") {
    const fallback =
      process.env.AUTH_SECRET?.trim() ||
      process.env.NEXTAUTH_SECRET?.trim() ||
      "dev-oauth-state-secret-change-me";

    if (!warnedAboutDevFallback) {
      warnedAboutDevFallback = true;
      console.warn("[OAuth] OAUTH_STATE_SECRET missing; using non-production fallback secret.");
    }

    return fallback;
  }

  throw new Error("Missing OAUTH_STATE_SECRET for OAuth state signing");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Buffer.from(padded, "base64");
}

export function generatePKCEVerifier(): string {
  return base64UrlEncode(crypto.randomBytes(48));
}

export function generatePKCEChallenge(verifier: string): string {
  return base64UrlEncode(crypto.createHash("sha256").update(verifier).digest());
}

export function signOAuthState(payload: OAuthStatePayload): string {
  const secret = getOAuthStateSecret();
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(encodedPayload).digest()
  );
  return `${encodedPayload}.${signature}`;
}

export function verifyOAuthState(state: string, ttlSeconds = DEFAULT_STATE_TTL_SECONDS): OAuthStatePayload {
  const [encodedPayload, signature] = state.split(".");
  if (!encodedPayload || !signature) {
    throw new Error("Invalid OAuth state format");
  }

  const secret = getOAuthStateSecret();
  const expectedSignature = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(encodedPayload).digest()
  );

  const valid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  if (!valid) {
    throw new Error("OAuth state signature verification failed");
  }

  const payload = JSON.parse(base64UrlDecode(encodedPayload).toString("utf-8")) as OAuthStatePayload;
  const now = Math.floor(Date.now() / 1000);
  if (!payload.issuedAt || now - payload.issuedAt > ttlSeconds) {
    throw new Error("OAuth state expired");
  }

  return payload;
}

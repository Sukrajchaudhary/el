import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { getAppsyncApiKeyFromOutputs, runWithDataAuth } from "@/lib/server-data";

const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID || "";
const region = process.env.AWS_REGION || "us-east-1";
const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
const jwksUrl = `${issuer}/.well-known/jwks.json`;

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getServerDataAuthMode(): "jwt" | "apiKey" {
  const raw = process.env.SOCIAL_SERVER_DATA_AUTH_MODE?.trim().toLowerCase();
  return raw === "apikey" || raw === "api_key" ? "apiKey" : "jwt";
}

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(jwksUrl), { timeoutDuration: 8000 });
  }
  return jwks;
}

function getAllowedClientIds(): string[] {
  const primary = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID || "";
  const extra = process.env.COGNITO_ALLOWED_CLIENT_IDS || "";
  return Array.from(new Set([primary, ...extra.split(",")].map((x) => x.trim()).filter(Boolean)));
}

function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.slice(7);
}

export type VerifiedToken = {
  sub: string;
  email?: string;
  aud?: string;
  client_id?: string;
  ["cognito:username"]?: string;
  [key: string]: unknown;
};

type ValidAuth = {
  valid: true;
  jwt: string;
  userId: string;
  email: string;
};

type InvalidAuth = { valid: false };

function isAllowedClient(payload: VerifiedToken): boolean {
  const allowed = getAllowedClientIds();
  if (allowed.length === 0) {
    return process.env.NODE_ENV !== "production";
  }

  const aud = typeof payload.aud === "string" ? payload.aud.trim() : "";
  const clientId = typeof payload.client_id === "string" ? payload.client_id.trim() : "";
  return (aud.length > 0 && allowed.includes(aud)) || (clientId.length > 0 && allowed.includes(clientId));
}

export async function validateRequest(authHeader: string | undefined): Promise<ValidAuth | InvalidAuth> {
  const token = extractTokenFromHeader(authHeader);
  if (!token) {
    return { valid: false };
  }

  try {
    const verified = await jwtVerify(token, getJwks(), { issuer });
    const payload = verified.payload as VerifiedToken;

    if (!payload.sub || !isAllowedClient(payload)) {
      return { valid: false };
    }

    const email =
      typeof payload.email === "string"
        ? payload.email
        : typeof payload["cognito:username"] === "string"
        ? payload["cognito:username"]
        : "";

    return {
      valid: true,
      jwt: token,
      userId: payload.sub,
      email,
    };
  } catch {
    return { valid: false };
  }
}

export type SharedAuthContext = Exclude<Awaited<ReturnType<typeof validateRequest>>, { valid: false }>;

export class SharedApiAuthError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "SharedApiAuthError";
  }
}

async function withServerApiKeyDataAuth<T>(handler: () => Promise<T>): Promise<T> {
  const key = process.env.AMPLIFY_GRAPHQL_API_KEY?.trim() || getAppsyncApiKeyFromOutputs();
  if (!key) {
    throw new SharedApiAuthError(
      500,
      "Set AMPLIFY_GRAPHQL_API_KEY or deploy to populate amplify_outputs.json data.api_key"
    );
  }
  return runWithDataAuth({ kind: "apiKey", apiKey: key }, handler);
}

export async function withSharedAuth<T>(req: NextRequest, handler: (auth: SharedAuthContext) => Promise<T>): Promise<T> {
  const auth = await validateRequest(req.headers.get("authorization") || "");
  if (!auth.valid) {
    throw new SharedApiAuthError(401, "Unauthorized");
  }

  if (getServerDataAuthMode() === "apiKey") {
    return withServerApiKeyDataAuth(() => handler(auth));
  }

  return runWithDataAuth({ kind: "jwt", jwt: auth.jwt }, () => handler(auth));
}

export function jsonError(error: unknown, fallback: string): NextResponse {
  if (error instanceof SharedApiAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[API]", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

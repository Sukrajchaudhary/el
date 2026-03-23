import { createRemoteJWKSet, jwtVerify } from "jose";

const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID || "";
const region = process.env.AWS_REGION || "us-east-1";
const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
const jwksUrl = `${issuer}/.well-known/jwks.json`;
const jwks = createRemoteJWKSet(new URL(jwksUrl));

export type VerifiedToken = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  ["cognito:username"]?: string;
  aud?: string;
  client_id?: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
};

export async function verifyToken(token: string): Promise<VerifiedToken | null> {
  try {
    const decoded = await jwtVerify(token, jwks, { issuer });
    return decoded.payload as unknown as VerifiedToken;
  } catch (error) {
    console.error("[Auth] Token verification failed:", error);
    return null;
  }
}

export function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.slice(7);
}

// Helper for validating request token
export async function validateRequest(
  authHeader: string | undefined
): Promise<{ valid: false } | { valid: true; userId: string; email: string }> {
  const token = extractTokenFromHeader(authHeader);
  if (!token) {
    return { valid: false };
  }

  try {
    const payload = await verifyToken(token);
    if (!payload) {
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

    return { valid: true, userId, email: emailFromToken };
  } catch (error) {
    console.error("[Auth] Request validation error:", error);
    return { valid: false };
  }
}

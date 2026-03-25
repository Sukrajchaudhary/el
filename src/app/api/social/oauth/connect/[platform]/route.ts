import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { validateRequest } from "@/lib/auth-verify";
import type { SocialPlatform } from "@/lib/data/model-types";
import {
  buildAuthorizationUrl,
  generatePKCEChallenge,
  generatePKCEVerifier,
  signOAuthState,
  SUPPORTED_SOCIAL_PLATFORMS,
} from "@/lib/oauth";
import { resolveRedirectUri } from "@/lib/oauth/oauth-client";

function isSocialPlatform(value: string): value is SocialPlatform {
  return value === "facebook" && (SUPPORTED_SOCIAL_PLATFORMS as string[]).includes(value);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ platform: string }> }
) {
  try {
    const auth = await validateRequest(req.headers.get("authorization") || "");
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { platform: platformParam } = await context.params;
    if (!isSocialPlatform(platformParam)) {
      return NextResponse.json({ error: "Unsupported social platform" }, { status: 400 });
    }

    const platform = platformParam as SocialPlatform;
    const nonce = randomUUID();

    const codeVerifier = platform === "x" ? generatePKCEVerifier() : undefined;
    const state = signOAuthState({
      platform,
      tenantId: auth.tenantId,
      userId: auth.userId,
      nonce,
      codeVerifier,
      issuedAt: Math.floor(Date.now() / 1000),
    });

    const redirectUri = resolveRedirectUri(platform, req.nextUrl.origin);
    const authUrl = buildAuthorizationUrl({
      platform,
      redirectUri,
      state,
      codeChallenge: codeVerifier ? generatePKCEChallenge(codeVerifier) : undefined,
    });

    return NextResponse.json(
      {
        platform,
        authUrl,
        state,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[OAuth] Connect route error:", error);
    
    // Check if this is a missing credential error
    const message = error instanceof Error ? error.message : "Failed to initiate OAuth connection";
    const isMissingCredential = message.includes("Missing required OAuth credential");
    
    // Return 400 for config errors, 500 for other errors
    const statusCode = isMissingCredential ? 400 : 500;
    
    return NextResponse.json(
      { 
        error: message,
        code: isMissingCredential ? "MISSING_OAUTH_CONFIG" : "OAUTH_INIT_ERROR",
        details: isMissingCredential 
          ? "The OAuth credentials for this platform are not configured. Please contact your administrator."
          : undefined
      }, 
      { status: statusCode }
    );
  }
}

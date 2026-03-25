import { NextRequest, NextResponse } from "next/server";
import { runWithDataAuth } from "@/lib/data/auth-context";
import { getAppsyncApiKeyFromOutputs } from "@/lib/data/amplify-data";
import { validateRequest } from "@/lib/auth-verify";

function getServerDataAuthMode(): "jwt" | "apiKey" {
  const raw = process.env.SOCIAL_SERVER_DATA_AUTH_MODE?.trim().toLowerCase();
  return raw === "apikey" || raw === "api_key" ? "apiKey" : "jwt";
}

export async function withAuthenticatedDataAuth<T>(
  req: NextRequest,
  handler: (auth: Exclude<Awaited<ReturnType<typeof validateRequest>>, { valid: false }>) => Promise<T>
): Promise<T> {
  const authHeader = req.headers.get("authorization") || "";
  const auth = await validateRequest(authHeader);
  if (!auth.valid) {
    throw new SocialApiAuthError(401, "Unauthorized");
  }

  if (getServerDataAuthMode() === "apiKey") {
    return withServerApiKeyDataAuth(() => handler(auth));
  }

  return runWithDataAuth({ kind: "jwt", jwt: auth.jwt }, () => handler(auth));
}

export class SocialApiAuthError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "SocialApiAuthError";
  }
}

export function jsonError(error: unknown, fallback: string): NextResponse {
  if (error instanceof SocialApiAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[API]", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function withServerApiKeyDataAuth<T>(handler: () => Promise<T>): Promise<T> {
  const key = process.env.AMPLIFY_GRAPHQL_API_KEY?.trim() || getAppsyncApiKeyFromOutputs();
  if (!key) {
    throw new SocialApiAuthError(
      500,
      "Set AMPLIFY_GRAPHQL_API_KEY or deploy to populate amplify_outputs.json data.api_key"
    );
  }
  return runWithDataAuth({ kind: "apiKey", apiKey: key }, handler);
}

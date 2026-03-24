import { NextResponse } from "next/server";
import { getOAuthSetupStatus } from "@/lib/social/validate-config";

export async function GET() {
  const oauthStatus = getOAuthSetupStatus();
  
  return NextResponse.json(
    {
      ok: true,
      now: new Date().toISOString(),
      oauth: {
        platforms: oauthStatus,
        allConfigured: Object.values(oauthStatus).every((s) => s.configured),
      },
    },
    { status: 200 }
  );
}

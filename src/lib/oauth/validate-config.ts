/**
 * Validates that all required OAuth credentials are configured.
 * Call this early in app initialization to catch missing credentials before runtime.
 */

import { SUPPORTED_SOCIAL_PLATFORMS } from "./platforms";
import type { SocialPlatform } from "@/lib/data/model-types";
import { getPlatformConfig } from "./platforms";

export function validateOAuthConfig(): { valid: boolean; missing: string[] } {
  const missing: string[] = [];

  for (const platform of SUPPORTED_SOCIAL_PLATFORMS) {
    const config = getPlatformConfig(platform as SocialPlatform);
    
    const clientIdValue = process.env[config.clientIdEnv];
    if (!clientIdValue || clientIdValue.includes("replace_with")) {
      missing.push(`${config.clientIdEnv} (required for ${platform})`);
    }

    if (config.clientSecretEnv) {
      const secretValue = process.env[config.clientSecretEnv];
      if (!secretValue || secretValue.includes("replace_with")) {
        missing.push(`${config.clientSecretEnv} (required for ${platform})`);
      }
    }
  }

  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Logs warnings for any missing OAuth credentials.
 * Useful during development to identify incomplete setup.
 */
export function logOAuthConfigStatus(): void {
  const validation = validateOAuthConfig();

  if (!validation.valid) {
    console.warn("\n⚠️  OAuth Credentials Missing or Placeholder:");
    console.warn("====================================================");
    validation.missing.forEach((missing) => {
      console.warn(`  - ${missing}`);
    });
    console.warn("\nSetup instructions: See .env.example and SOCIAL_SCHEDULER_IMPLEMENTATION.md section 18.11.1");
    console.warn("Social account connection will fail until these credentials are configured.\n");
  } else {
    console.log("✅ All OAuth credentials are configured");
  }
}

/**
 * Get the status of each platform's OAuth setup (for admin dashboard).
 */
export function getOAuthSetupStatus(): Record<
  SocialPlatform,
  { configured: boolean; envVar: string }
> {
  const status: Record<
    SocialPlatform,
    { configured: boolean; envVar: string }
  > = {
    facebook: { configured: false, envVar: "" },
    instagram: { configured: false, envVar: "" },
    linkedin: { configured: false, envVar: "" },
    x: { configured: false, envVar: "" },
    tiktok: { configured: false, envVar: "" },
    youtube: { configured: false, envVar: "" },
  };

  for (const platform of SUPPORTED_SOCIAL_PLATFORMS) {
    const config = getPlatformConfig(platform as SocialPlatform);
    const clientId = process.env[config.clientIdEnv];
    status[platform] = {
      configured: !!clientId && !clientId.includes("replace_with"),
      envVar: config.clientIdEnv,
    };
  }

  return status;
}

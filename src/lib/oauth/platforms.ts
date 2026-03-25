import type { SocialPlatform } from "@/lib/data/model-types";

export type OAuthPlatformConfig = {
  platform: SocialPlatform;
  authUrl: string;
  tokenUrl: string;
  revokeUrl?: string;
  scopes: string[];
  usesPkce: boolean;
  profileUrl?: string;
  clientIdEnv: string;
  clientSecretEnv?: string;
};

export const SUPPORTED_SOCIAL_PLATFORMS: SocialPlatform[] = [
  "facebook",
  "instagram",
  "linkedin",
  "x",
  "tiktok",
  "youtube",
];

const PLATFORM_CONFIGS: Record<SocialPlatform, OAuthPlatformConfig> = {
  facebook: {
    platform: "facebook",
    authUrl: "https://www.facebook.com/v23.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v23.0/oauth/access_token",
    revokeUrl: "https://graph.facebook.com/me/permissions",
    scopes: ["pages_manage_posts", "pages_read_engagement", "pages_show_list", "business_management"],
    usesPkce: false,
    profileUrl: "https://graph.facebook.com/me?fields=id,name",
    clientIdEnv: "FACEBOOK_CLIENT_ID",
    clientSecretEnv: "FACEBOOK_CLIENT_SECRET",
  },
  instagram: {
    platform: "instagram",
    authUrl: "https://www.facebook.com/v23.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v23.0/oauth/access_token",
    revokeUrl: "https://graph.facebook.com/me/permissions",
    scopes: ["instagram_basic", "instagram_content_publish", "pages_show_list", "business_management"],
    usesPkce: false,
    profileUrl: "https://graph.facebook.com/me?fields=id,name",
    clientIdEnv: "INSTAGRAM_CLIENT_ID",
    clientSecretEnv: "INSTAGRAM_CLIENT_SECRET",
  },
  linkedin: {
    platform: "linkedin",
    authUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    revokeUrl: "https://api.linkedin.com/v2/revoke",
    scopes: ["openid", "profile", "email", "w_member_social", "r_organization_admin", "rw_organization_admin"],
    usesPkce: false,
    profileUrl: "https://api.linkedin.com/v2/userinfo",
    clientIdEnv: "LINKEDIN_CLIENT_ID",
    clientSecretEnv: "LINKEDIN_CLIENT_SECRET",
  },
  x: {
    platform: "x",
    authUrl: "https://twitter.com/i/oauth2/authorize",
    tokenUrl: "https://api.twitter.com/2/oauth2/token",
    revokeUrl: "https://api.twitter.com/2/oauth2/revoke",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    usesPkce: true,
    profileUrl: "https://api.twitter.com/2/users/me",
    clientIdEnv: "X_CLIENT_ID",
    clientSecretEnv: "X_CLIENT_SECRET",
  },
  tiktok: {
    platform: "tiktok",
    authUrl: "https://www.tiktok.com/v2/auth/authorize/",
    tokenUrl: "https://open.tiktokapis.com/v2/oauth/token/",
    revokeUrl: "https://open.tiktokapis.com/v2/oauth/revoke/",
    scopes: ["user.info.basic", "video.publish", "video.upload", "video.list"],
    usesPkce: false,
    profileUrl: "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",
    clientIdEnv: "TIKTOK_CLIENT_KEY",
    clientSecretEnv: "TIKTOK_CLIENT_SECRET",
  },
  youtube: {
    platform: "youtube",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    revokeUrl: "https://oauth2.googleapis.com/revoke",
    scopes: [
      "openid",
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/yt-analytics.readonly",
    ],
    usesPkce: false,
    profileUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
    clientIdEnv: "YOUTUBE_CLIENT_ID",
    clientSecretEnv: "YOUTUBE_CLIENT_SECRET",
  },
};

export function getPlatformConfig(platform: SocialPlatform): OAuthPlatformConfig {
  return PLATFORM_CONFIGS[platform];
}

export function getOAuthRedirectUri(platform: SocialPlatform, requestOrigin?: string): string {
  const configured = process.env.PUBLIC_APP_BASE_URL || process.env.NEXT_PUBLIC_APP_BASE_URL;
  const baseUrl = configured || requestOrigin;
  if (!baseUrl) {
    throw new Error("Missing PUBLIC_APP_BASE_URL or request origin for OAuth redirect generation");
  }

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${normalizedBase}/api/social/oauth/callback/${platform}`;
}

export function getClientCredentials(platform: SocialPlatform): { clientId: string; clientSecret?: string } {
  const config = getPlatformConfig(platform);
  const clientId = process.env[config.clientIdEnv]?.trim() || "";
  const clientSecret = config.clientSecretEnv ? process.env[config.clientSecretEnv]?.trim() || "" : "";

  if (!clientId) {
    const errorMsg = `Missing required OAuth credential: ${config.clientIdEnv}

Please set this environment variable before trying to connect ${platform}.
See .env.example for required OAuth credentials from each provider's developer portal.

Setup guide: SOCIAL_SCHEDULER_IMPLEMENTATION.md section 18.11.1 - OAuth Credentials and Secret Sources`;
    throw new Error(errorMsg);
  }

  if (!config.usesPkce && config.clientSecretEnv && !clientSecret) {
    const errorMsg = `Missing required OAuth credential: ${config.clientSecretEnv}

The ${platform} OAuth flow requires both client ID and client secret.
Please set this environment variable and try again.
See .env.example for all required OAuth credentials.`;
    throw new Error(errorMsg);
  }

  return {
    clientId,
    clientSecret: clientSecret || undefined,
  };
}

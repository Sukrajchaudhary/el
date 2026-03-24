import type { SocialPlatform } from "@/lib/Schema";
import { getClientCredentials, getOAuthRedirectUri, getPlatformConfig } from "@/lib/social/platforms";

type TokenExchangeResult = {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
  tokenType?: string;
  providerTokenId?: string;
};

export type OAuthProfile = {
  platformAccountId: string;
  accountName: string;
  metadata?: Record<string, unknown>;
};

function asFormBody(params: Record<string, string | undefined>): URLSearchParams {
  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      form.set(key, value);
    }
  }
  return form;
}

async function postForm<T>(url: string, form: URLSearchParams, extraHeaders?: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...extraHeaders,
    },
    body: form.toString(),
  });

  const raw = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw;
  }

  if (!response.ok) {
    throw new Error(`OAuth token request failed (${response.status}): ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }

  return parsed as T;
}

export async function exchangeOAuthCode(params: {
  platform: SocialPlatform;
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}): Promise<TokenExchangeResult> {
  const { platform, code, redirectUri, codeVerifier } = params;
  const config = getPlatformConfig(platform);
  const credentials = getClientCredentials(platform);

  if (platform === "x") {
    const response = await postForm<Record<string, unknown>>(
      config.tokenUrl,
      asFormBody({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: credentials.clientId,
        code_verifier: codeVerifier,
      })
    );

    return {
      accessToken: String(response.access_token || ""),
      refreshToken: response.refresh_token ? String(response.refresh_token) : undefined,
      expiresIn: response.expires_in ? Number(response.expires_in) : undefined,
      scope: response.scope ? String(response.scope) : undefined,
      tokenType: response.token_type ? String(response.token_type) : undefined,
    };
  }

  if (platform === "tiktok") {
    const response = await postForm<Record<string, unknown>>(
      config.tokenUrl,
      asFormBody({
        client_key: credentials.clientId,
        client_secret: credentials.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      })
    );

    const data = (response.data || {}) as Record<string, unknown>;
    return {
      accessToken: String(data.access_token || ""),
      refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
      expiresIn: data.expires_in ? Number(data.expires_in) : undefined,
      tokenType: data.token_type ? String(data.token_type) : undefined,
      providerTokenId: data.open_id ? String(data.open_id) : undefined,
      scope: data.scope ? String(data.scope) : undefined,
    };
  }

  const response = await postForm<Record<string, unknown>>(
    config.tokenUrl,
    asFormBody({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    })
  );

  return {
    accessToken: String(response.access_token || ""),
    refreshToken: response.refresh_token ? String(response.refresh_token) : undefined,
    expiresIn: response.expires_in ? Number(response.expires_in) : undefined,
    scope: response.scope ? String(response.scope) : undefined,
    tokenType: response.token_type ? String(response.token_type) : undefined,
    providerTokenId: response.user_id ? String(response.user_id) : undefined,
  };
}

export async function refreshOAuthToken(params: {
  platform: SocialPlatform;
  refreshToken: string;
  redirectUri?: string;
}): Promise<TokenExchangeResult> {
  const { platform, refreshToken, redirectUri } = params;
  const config = getPlatformConfig(platform);
  const credentials = getClientCredentials(platform);

  if (platform === "facebook" || platform === "instagram") {
    throw new Error(`Platform ${platform} does not support standard refresh token flow`);
  }

  if (platform === "x") {
    const response = await postForm<Record<string, unknown>>(
      config.tokenUrl,
      asFormBody({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: credentials.clientId,
      })
    );

    return {
      accessToken: String(response.access_token || ""),
      refreshToken: response.refresh_token ? String(response.refresh_token) : refreshToken,
      expiresIn: response.expires_in ? Number(response.expires_in) : undefined,
      scope: response.scope ? String(response.scope) : undefined,
      tokenType: response.token_type ? String(response.token_type) : undefined,
    };
  }

  if (platform === "tiktok") {
    const response = await postForm<Record<string, unknown>>(
      config.tokenUrl,
      asFormBody({
        client_key: credentials.clientId,
        client_secret: credentials.clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      })
    );

    const data = (response.data || {}) as Record<string, unknown>;
    return {
      accessToken: String(data.access_token || ""),
      refreshToken: data.refresh_token ? String(data.refresh_token) : refreshToken,
      expiresIn: data.expires_in ? Number(data.expires_in) : undefined,
      tokenType: data.token_type ? String(data.token_type) : undefined,
      providerTokenId: data.open_id ? String(data.open_id) : undefined,
      scope: data.scope ? String(data.scope) : undefined,
    };
  }

  const response = await postForm<Record<string, unknown>>(
    config.tokenUrl,
    asFormBody({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      redirect_uri: redirectUri,
    })
  );

  return {
    accessToken: String(response.access_token || ""),
    refreshToken: response.refresh_token ? String(response.refresh_token) : refreshToken,
    expiresIn: response.expires_in ? Number(response.expires_in) : undefined,
    scope: response.scope ? String(response.scope) : undefined,
    tokenType: response.token_type ? String(response.token_type) : undefined,
  };
}

export async function fetchPlatformProfile(platform: SocialPlatform, accessToken: string): Promise<OAuthProfile> {
  const config = getPlatformConfig(platform);

  if (!config.profileUrl) {
    return {
      platformAccountId: "unknown",
      accountName: `${platform} account`,
    };
  }

  const response = await fetch(config.profileUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${platform} profile (${response.status})`);
  }

  const payload = (await response.json()) as Record<string, unknown>;

  if (platform === "x") {
    const data = (payload.data || {}) as Record<string, unknown>;
    return {
      platformAccountId: String(data.id || "unknown"),
      accountName: String(data.name || data.username || "x account"),
      metadata: { username: data.username },
    };
  }

  if (platform === "linkedin") {
    return {
      platformAccountId: String(payload.sub || payload.id || "unknown"),
      accountName: String(payload.name || payload.given_name || "linkedin account"),
      metadata: { email: payload.email },
    };
  }

  if (platform === "tiktok") {
    const data = (payload.data || {}) as Record<string, unknown>;
    const user = (data.user || {}) as Record<string, unknown>;
    return {
      platformAccountId: String(user.open_id || "unknown"),
      accountName: String(user.display_name || "tiktok account"),
      metadata: user,
    };
  }

  if (platform === "youtube") {
    return {
      platformAccountId: String(payload.id || "unknown"),
      accountName: String(payload.name || payload.email || "youtube account"),
      metadata: { email: payload.email, picture: payload.picture },
    };
  }

  return {
    platformAccountId: String(payload.id || "unknown"),
    accountName: String(payload.name || `${platform} account`),
    metadata: payload,
  };
}

export function buildAuthorizationUrl(params: {
  platform: SocialPlatform;
  redirectUri: string;
  state: string;
  codeChallenge?: string;
}): string {
  const { platform, redirectUri, state, codeChallenge } = params;
  const config = getPlatformConfig(platform);
  const credentials = getClientCredentials(platform);
  const scopeParam = config.scopes.join(" ");

  if (platform === "tiktok") {
    const url = new URL(config.authUrl);
    url.searchParams.set("client_key", credentials.clientId);
    url.searchParams.set("scope", scopeParam.replace(/ /g, ","));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    return url.toString();
  }

  const url = new URL(config.authUrl);
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopeParam);
  url.searchParams.set("state", state);

  if (platform === "x" && codeChallenge) {
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }

  if (platform === "youtube") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
  }

  return url.toString();
}

export function resolveRedirectUri(platform: SocialPlatform, origin?: string): string {
  return getOAuthRedirectUri(platform, origin);
}

export async function revokeOAuthAccess(platform: SocialPlatform, accessToken: string): Promise<void> {
  const config = getPlatformConfig(platform);
  if (!config.revokeUrl) {
    return;
  }

  const credentials = getClientCredentials(platform);

  if (platform === "facebook" || platform === "instagram") {
    const url = new URL(config.revokeUrl);
    url.searchParams.set("access_token", accessToken);
    const response = await fetch(url.toString(), { method: "DELETE" });
    if (!response.ok) {
      throw new Error(`Failed to revoke ${platform} token`);
    }
    return;
  }

  if (platform === "x") {
    const response = await postForm<Record<string, unknown>>(
      config.revokeUrl,
      asFormBody({
        token: accessToken,
        client_id: credentials.clientId,
      })
    );
    if (response.error) {
      throw new Error(`Failed to revoke x token: ${String(response.error)}`);
    }
    return;
  }

  if (platform === "youtube") {
    const url = new URL(config.revokeUrl);
    url.searchParams.set("token", accessToken);
    const response = await fetch(url.toString(), { method: "POST" });
    if (!response.ok) {
      throw new Error("Failed to revoke youtube token");
    }
    return;
  }

  try {
    await postForm<Record<string, unknown>>(
      config.revokeUrl,
      asFormBody({
        token: accessToken,
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
      })
    );
  } catch (error) {
    throw new Error(`Failed to revoke ${platform} token: ${error instanceof Error ? error.message : "unknown"}`);
  }
}

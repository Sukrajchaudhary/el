import { fetchAuthSession } from "aws-amplify/auth";

const API_REQUEST_TIMEOUT_MS = 60000;
const AUTH_SESSION_TIMEOUT_MS = 10000;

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

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.clone().json();
    if (data && typeof data.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // No JSON body, use fallback
  }

  const statusText = response.statusText?.trim() || "Request failed";
  return `${fallback} (${response.status} ${statusText})`;
}

/**
 * Get Authorization header with Cognito token
 */
export async function getAuthHeader(): Promise<string | null> {
  try {
    const session = await withTimeout(
      fetchAuthSession(),
      AUTH_SESSION_TIMEOUT_MS,
      `Auth session timeout after ${AUTH_SESSION_TIMEOUT_MS}ms`
    );
    // Prefer ID token because Cognito custom attributes and groups are commonly present there.
    const token =
      session.tokens?.idToken?.toString() ||
      session.tokens?.accessToken?.toString();
    if (!token) return null;
    return `Bearer ${token}`;
  } catch (error) {
    console.error("[API] Failed to get auth token:", error);
    return null;
  }
}

/**
 * Fetch with auth header
 */
export async function fetchWithAuth(
  url: string,
  options?: RequestInit
): Promise<Response> {
  const auth = await getAuthHeader();
  if (!auth) {
    throw new Error("No authentication token available");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);

  if (options?.signal) {
    options.signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...options?.headers,
        "Authorization": auth,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`Request timeout after ${API_REQUEST_TIMEOUT_MS}ms: ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Profile API
export async function getUserProfile() {
  const response = await fetchWithAuth("/api/social/profiles");
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch profile"));
  }
  return response.json();
}

export async function updateUserProfile(data: {
  displayName: string;
  bio?: string;
  avatar?: string;
}) {
  const response = await fetchWithAuth("/api/social/profiles", {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to update profile"));
  }
  return response.json();
}

// Posts API
export async function getPostsByUser(userId?: string) {
  const url = userId ? `/api/social/posts?userId=${encodeURIComponent(userId)}` : "/api/social/posts";
  const response = await fetchWithAuth(url);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch posts"));
  }
  const data = await response.json();
  // API returns: { posts: SocialPost[] }
  return data.posts;
}

export async function createPost(content: string) {
  const response = await fetchWithAuth("/api/social/posts", {
    method: "POST",
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create post"));
  }
  return response.json();
}

// Social Accounts API
export async function getSocialAccounts(userId?: string) {
  const url = userId ? `/api/social/accounts?userId=${encodeURIComponent(userId)}` : "/api/social/accounts";
  const response = await fetchWithAuth(url);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch social accounts"));
  }
  const data = await response.json();
  return data.accounts;
}

export async function createSocialAccount(payload: {
  platform: "facebook" | "instagram" | "linkedin" | "x" | "tiktok" | "youtube";
  platformAccountId: string;
  accountName: string;
  accessTokenEncrypted: string;
  refreshTokenEncrypted?: string;
  tokenExpiresAt?: string;
  scopes?: string[];
}) {
  const response = await fetchWithAuth("/api/social/accounts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create social account"));
  }
  return response.json();
}

export async function initiateOAuthConnection(platform: "facebook" | "instagram" | "linkedin" | "x" | "tiktok" | "youtube") {
  const response = await fetchWithAuth(`/api/social/oauth/connect/${encodeURIComponent(platform)}`);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to initiate OAuth connection"));
  }
  return response.json() as Promise<{ platform: string; authUrl: string; state: string }>;
}

export async function disconnectSocialAccount(accountId: string) {
  const response = await fetchWithAuth(`/api/social/accounts?accountId=${encodeURIComponent(accountId)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to disconnect social account"));
  }
  return response.json();
}

// Scheduled Posts API
export async function getScheduledPosts(userId?: string) {
  const url = userId ? `/api/social/scheduled?userId=${encodeURIComponent(userId)}` : "/api/social/scheduled";
  const response = await fetchWithAuth(url);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch scheduled posts"));
  }
  const data = await response.json();
  return data.scheduledPosts;
}

export async function createScheduledPost(payload: {
  content: string;
  hashtags?: string[];
  mediaAssetIds?: string[];
  platforms: Array<"facebook" | "instagram" | "linkedin" | "x" | "tiktok" | "youtube">;
  publishAt?: string;
  timezone?: string;
  status?: "draft" | "scheduled";
  postNow?: boolean;
  idempotencyKey?: string;
}) {
  const response = await fetchWithAuth("/api/social/scheduled", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create scheduled post"));
  }
  return response.json();
}

// Media Center API
export async function getMediaAssets(options?: {
  userId?: string;
  status?: "uploaded" | "processed" | "failed" | "archived";
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (options?.userId) {
    params.set("userId", options.userId);
  }
  if (options?.status) {
    params.set("status", options.status);
  }
  if (options?.limit && Number.isFinite(options.limit)) {
    params.set("limit", String(options.limit));
  }

  const suffix = params.toString();
  const url = suffix ? `/api/social/media?${suffix}` : "/api/social/media";
  const response = await fetchWithAuth(url);

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch media assets"));
  }

  const data = await response.json();
  return data.assets;
}

export async function createMediaAsset(payload: {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "video/mp4";
  fileSizeBytes: number;
  s3KeyOriginal: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  checksumSha256?: string;
  s3KeyDerived?: string;
  status?: "uploaded" | "processed" | "failed" | "archived";
  processingError?: string;
  tags?: string[];
}) {
  const response = await fetchWithAuth("/api/social/media", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create media asset"));
  }

  return response.json();
}

// Inbox API
export async function getInboxItems(options?: {
  status?: "unread" | "read" | "replied";
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (options?.status) {
    params.set("status", options.status);
  }
  if (options?.limit && Number.isFinite(options.limit)) {
    params.set("limit", String(options.limit));
  }

  const suffix = params.toString();
  const url = suffix ? `/api/social/inbox?${suffix}` : "/api/social/inbox";
  const response = await fetchWithAuth(url);
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch inbox items"));
  }

  const data = await response.json();
  return data.items;
}

export async function createInboxItem(payload: {
  platform: "facebook" | "instagram" | "linkedin" | "x" | "tiktok" | "youtube";
  accountId: string;
  externalItemId: string;
  itemType: "comment" | "reply" | "message";
  content: string;
  externalPostId?: string;
  authorName?: string;
  authorId?: string;
  status?: "unread" | "read" | "replied";
  receivedAt?: string;
}) {
  const response = await fetchWithAuth("/api/social/inbox", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create inbox item"));
  }

  return response.json();
}

export async function updateInboxItemStatus(payload: {
  inboxItemId: string;
  status: "unread" | "read" | "replied";
}) {
  const response = await fetchWithAuth("/api/social/inbox", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to update inbox item status"));
  }

  return response.json();
}

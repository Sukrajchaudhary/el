import { fetchAuthSession } from "aws-amplify/auth";

/**
 * Get Authorization header with Cognito token
 */
export async function getAuthHeader(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    const token = session.tokens?.accessToken?.toString();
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

  return fetch(url, {
    ...options,
    headers: {
      ...options?.headers,
      "Authorization": auth,
      "Content-Type": "application/json",
    },
  });
}

// Profile API
export async function getUserProfile() {
  const response = await fetchWithAuth("/api/social/profiles");
  if (!response.ok) {
    throw new Error(`Failed to fetch profile: ${response.statusText}`);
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
    throw new Error(`Failed to update profile: ${response.statusText}`);
  }
  return response.json();
}

// Posts API
export async function getPostsByUser(userId: string) {
  const response = await fetchWithAuth(`/api/social/posts?userId=${userId}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch posts: ${response.statusText}`);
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
    throw new Error(`Failed to create post: ${response.statusText}`);
  }
  return response.json();
}

// Comments API
export async function getCommentsByPost(postId: string) {
  const response = await fetchWithAuth(
    `/api/social/comments?postId=${postId}`
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch comments: ${response.statusText}`);
  }
  const data = await response.json();
  // API returns: { comments: SocialComment[] }
  return data.comments;
}

export async function addComment(postId: string, content: string) {
  const response = await fetchWithAuth("/api/social/comments", {
    method: "POST",
    body: JSON.stringify({ postId, content }),
  });
  if (!response.ok) {
    throw new Error(`Failed to add comment: ${response.statusText}`);
  }
  return response.json();
}

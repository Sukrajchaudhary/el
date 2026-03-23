import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
export const docClient = DynamoDBDocumentClient.from(client);

function normalizeNamePart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function buildDynamicTableName(resource: "profiles" | "posts" | "comments" | "likes"): string {
  const namespaceRaw = process.env.SOCIAL_TABLE_NAMESPACE?.trim() || "";
  const stageRaw =
    process.env.SOCIAL_TABLE_STAGE?.trim() ||
    (process.env.NODE_ENV === "production" ? "prod" : "dev");

  const namespace = normalizeNamePart(namespaceRaw);
  const stage = normalizeNamePart(stageRaw) || "dev";

  if (namespace) {
    return `social-${resource}-${namespace}`;
  }

  return `social-${resource}-${stage}`;
}

export const tables = {
  socialProfiles: process.env.SOCIAL_PROFILES_TABLE || buildDynamicTableName("profiles"),
  socialPosts: process.env.SOCIAL_POSTS_TABLE || buildDynamicTableName("posts"),
  socialComments: process.env.SOCIAL_COMMENTS_TABLE || buildDynamicTableName("comments"),
  socialLikes: process.env.SOCIAL_LIKES_TABLE || buildDynamicTableName("likes"),
};

export type SocialProfile = {
  userId: string;
  email: string;
  displayName: string;
  bio?: string;
  avatar?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialPost = {
  postId: string;
  userId: string;
  content: string;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialComment = {
  commentId: string;
  postId: string;
  userId: string;
  content: string;
  likesCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SocialLike = {
  likeId: string;
  postId: string;
  userId: string;
  createdAt: string;
};

export async function getSocialProfile(userId: string): Promise<SocialProfile | null> {
  try {
    const result = await docClient.send(
      new GetCommand({
        TableName: tables.socialProfiles,
        Key: { userId },
      })
    );
    return (result.Item as SocialProfile) || null;
  } catch (error) {
    console.error("[DynamoDB] Error getting profile:", error);
    return null;
  }
}

export async function createOrUpdateProfile(profile: SocialProfile): Promise<SocialProfile> {
  try {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialProfiles,
        Item: profile,
      })
    );
    return profile;
  } catch (error) {
    console.error("[DynamoDB] Error creating/updating profile:", error);
    throw error;
  }
}

export async function createPost(post: SocialPost): Promise<SocialPost> {
  try {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialPosts,
        Item: post,
      })
    );
    return post;
  } catch (error) {
    console.error("[DynamoDB] Error creating post:", error);
    throw error;
  }
}

export async function getPostsByUser(userId: string): Promise<SocialPost[]> {
  try {
    const result = await docClient.send(
      new QueryCommand({
        TableName: tables.socialPosts,
        IndexName: "userIdIndex",
        KeyConditionExpression: "userId = :userId",
        ExpressionAttributeValues: {
          ":userId": userId,
        },
      })
    );
    return (result.Items as SocialPost[]) || [];
  } catch (error) {
    console.error("[DynamoDB] Error getting posts by user:", error);
    throw error;
  }
}

export async function addComment(comment: SocialComment): Promise<SocialComment> {
  try {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialComments,
        Item: comment,
      })
    );
    return comment;
  } catch (error) {
    console.error("[DynamoDB] Error adding comment:", error);
    throw error;
  }
}

export async function getCommentsByPost(postId: string): Promise<SocialComment[]> {
  try {
    const result = await docClient.send(
      new QueryCommand({
        TableName: tables.socialComments,
        IndexName: "postIdIndex",
        KeyConditionExpression: "postId = :postId",
        ExpressionAttributeValues: {
          ":postId": postId,
        },
      })
    );
    return (result.Items as SocialComment[]) || [];
  } catch (error) {
    console.error("[DynamoDB] Error getting comments:", error);
    throw error;
  }
}

export async function addLike(like: SocialLike): Promise<void> {
  try {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialLikes,
        Item: like,
      })
    );
  } catch (error) {
    console.error("[DynamoDB] Error adding like:", error);
    throw error;
  }
}

export async function removeLike(likeId: string): Promise<void> {
  try {
    await docClient.send(
      new DeleteCommand({
        TableName: tables.socialLikes,
        Key: { likeId },
      })
    );
  } catch (error) {
    console.error("[DynamoDB] Error removing like:", error);
    throw error;
  }
}

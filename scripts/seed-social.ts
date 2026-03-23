import { randomUUID } from "node:crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { docClient, tables, type SocialComment, type SocialPost, type SocialProfile } from "../src/lib/dynamodb";

async function seedProfiles() {
  const now = new Date().toISOString();
  const profiles: SocialProfile[] = [
    {
      userId: "seed-user-1",
      email: "alice@example.com",
      displayName: "Alice",
      bio: "Building in public.",
      avatar: "",
      followersCount: 12,
      followingCount: 4,
      postsCount: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      userId: "seed-user-2",
      email: "bob@example.com",
      displayName: "Bob",
      bio: "Coffee and code.",
      avatar: "",
      followersCount: 6,
      followingCount: 9,
      postsCount: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const profile of profiles) {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialProfiles,
        Item: profile,
      })
    );
  }

  return profiles;
}

async function seedPosts(profiles: SocialProfile[]) {
  const now = new Date().toISOString();
  const posts: SocialPost[] = [
    {
      postId: randomUUID(),
      userId: profiles[0].userId,
      content: "Hello from Socil seed post #1",
      likesCount: 3,
      commentsCount: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      postId: randomUUID(),
      userId: profiles[0].userId,
      content: "Hello from Socil seed post #2",
      likesCount: 1,
      commentsCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      postId: randomUUID(),
      userId: profiles[1].userId,
      content: "Socil seed post from Bob",
      likesCount: 2,
      commentsCount: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const post of posts) {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialPosts,
        Item: post,
      })
    );
  }

  return posts;
}

async function seedComments(posts: SocialPost[], profiles: SocialProfile[]) {
  const now = new Date().toISOString();
  const comments: SocialComment[] = [
    {
      commentId: randomUUID(),
      postId: posts[0].postId,
      userId: profiles[1].userId,
      content: "Nice post!",
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      commentId: randomUUID(),
      postId: posts[2].postId,
      userId: profiles[0].userId,
      content: "Welcome to Socil.",
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const comment of comments) {
    await docClient.send(
      new PutCommand({
        TableName: tables.socialComments,
        Item: comment,
      })
    );
  }
}

async function main() {
  if (!process.env.AWS_REGION) {
    throw new Error("AWS_REGION is required in environment");
  }

  console.log("Seeding Socil tables:", tables);

  const profiles = await seedProfiles();
  const posts = await seedPosts(profiles);
  await seedComments(posts, profiles);

  console.log("Socil seed completed successfully.");
}

main().catch((error) => {
  console.error("Socil seed failed:", error);
  process.exit(1);
});

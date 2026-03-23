import {
  CreateTableCommand,
  DynamoDBClient,
  DescribeTableCommand,
  type GlobalSecondaryIndex,
} from "@aws-sdk/client-dynamodb";

const region = process.env.AWS_REGION || "us-east-1";
const client = new DynamoDBClient({ region });

function normalizeNamePart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function getArgValue(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const arg = process.argv.find((entry) => entry.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

function buildDynamicTableName(resource: "profiles" | "posts" | "comments" | "likes"): string {
  const namespaceRaw =
    getArgValue("namespace") || process.env.SOCIAL_TABLE_NAMESPACE?.trim() || "";
  const stageRaw =
    getArgValue("stage") ||
    process.env.SOCIAL_TABLE_STAGE?.trim() ||
    (process.env.NODE_ENV === "production" ? "prod" : "dev");

  const namespace = normalizeNamePart(namespaceRaw);
  const stage = normalizeNamePart(stageRaw) || "dev";

  if (namespace) {
    return `social-${resource}-${namespace}`;
  }

  return `social-${resource}-${stage}`;
}

const tableNames = {
  profiles: process.env.SOCIAL_PROFILES_TABLE || buildDynamicTableName("profiles"),
  posts: process.env.SOCIAL_POSTS_TABLE || buildDynamicTableName("posts"),
  comments: process.env.SOCIAL_COMMENTS_TABLE || buildDynamicTableName("comments"),
  likes: process.env.SOCIAL_LIKES_TABLE || buildDynamicTableName("likes"),
};

async function tableExists(tableName: string): Promise<boolean> {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "name" in error &&
      (error as { name: string }).name === "ResourceNotFoundException"
    ) {
      return false;
    }
    throw error;
  }
}

async function waitForActive(tableName: string): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const result = await client.send(new DescribeTableCommand({ TableName: tableName }));
    const status = result.Table?.TableStatus;
    if (status === "ACTIVE") {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }

  throw new Error(`Timed out waiting for table ${tableName} to become ACTIVE`);
}

async function createTable(params: {
  tableName: string;
  hashKey: { name: string; type: "S" | "N" | "B" };
  rangeKey?: { name: string; type: "S" | "N" | "B" };
  gsis?: GlobalSecondaryIndex[];
}): Promise<void> {
  if (await tableExists(params.tableName)) {
    console.log(`Table exists, skipping: ${params.tableName}`);
    return;
  }

  const attributeMap = new Map<string, "S" | "N" | "B">();
  attributeMap.set(params.hashKey.name, params.hashKey.type);

  if (params.rangeKey) {
    attributeMap.set(params.rangeKey.name, params.rangeKey.type);
  }

  for (const gsi of params.gsis || []) {
    for (const key of gsi.KeySchema || []) {
      if (!key.AttributeName) {
        continue;
      }
      if (!attributeMap.has(key.AttributeName)) {
        attributeMap.set(key.AttributeName, "S");
      }
    }
  }

  await client.send(
    new CreateTableCommand({
      TableName: params.tableName,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: Array.from(attributeMap.entries()).map(([name, type]) => ({
        AttributeName: name,
        AttributeType: type,
      })),
      KeySchema: [
        { AttributeName: params.hashKey.name, KeyType: "HASH" },
        ...(params.rangeKey ? [{ AttributeName: params.rangeKey.name, KeyType: "RANGE" as const }] : []),
      ],
      GlobalSecondaryIndexes: params.gsis,
    })
  );

  await waitForActive(params.tableName);
  console.log(`Created table: ${params.tableName}`);
}

async function main() {
  console.log(`Creating Socil DynamoDB tables in region ${region}...`);
  console.log("Resolved table names:", tableNames);

  await createTable({
    tableName: tableNames.profiles,
    hashKey: { name: "userId", type: "S" },
  });

  await createTable({
    tableName: tableNames.posts,
    hashKey: { name: "postId", type: "S" },
    gsis: [
      {
        IndexName: "userIdIndex",
        KeySchema: [
          { AttributeName: "userId", KeyType: "HASH" },
          { AttributeName: "createdAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  });

  await createTable({
    tableName: tableNames.comments,
    hashKey: { name: "commentId", type: "S" },
    gsis: [
      {
        IndexName: "postIdIndex",
        KeySchema: [
          { AttributeName: "postId", KeyType: "HASH" },
          { AttributeName: "createdAt", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  });

  await createTable({
    tableName: tableNames.likes,
    hashKey: { name: "likeId", type: "S" },
  });

  console.log("Socil DynamoDB setup complete.");
}

main().catch((error) => {
  console.error("Failed to create Socil tables:", error);
  process.exit(1);
});

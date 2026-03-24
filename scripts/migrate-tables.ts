import {
  CreateTableCommand,
  DynamoDBClient,
  DescribeTableCommand,
  type AttributeDefinition,
  type GlobalSecondaryIndex,
  type KeySchemaElement,
} from "@aws-sdk/client-dynamodb";

const region = process.env.AWS_REGION || "us-east-1";
const client = new DynamoDBClient({ region });

function getArgValue(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const arg = process.argv.find((entry) => entry.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

function getArgValues(flag: string): string[] {
  const raw = getArgValue(flag);
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

type IndexSchema = { key: string; sortKey?: string };
type RuntimeTableSchema = {
  tableName: string;
  primaryKey: string;
  sortKey?: string;
  indexes?: Record<string, IndexSchema>;
};

type TableRegistry = Record<string, RuntimeTableSchema>;

function setSchemaEnvFromArgs(): void {
  const namespaceArg = getArgValue("namespace");
  const stageArg = getArgValue("stage");

  if (namespaceArg) {
    process.env.SOCIAL_TABLE_NAMESPACE = namespaceArg;
  }
  if (stageArg) {
    process.env.SOCIAL_TABLE_STAGE = stageArg;
  }
}

function buildKeySchema(hashKey: string, sortKey?: string): KeySchemaElement[] {
  const keys: KeySchemaElement[] = [{ AttributeName: hashKey, KeyType: "HASH" }];
  if (sortKey) {
    keys.push({ AttributeName: sortKey, KeyType: "RANGE" });
  }
  return keys;
}

function buildGsis(indexes?: Record<string, IndexSchema>): GlobalSecondaryIndex[] | undefined {
  if (!indexes || Object.keys(indexes).length === 0) {
    return undefined;
  }

  return Object.entries(indexes).map(([indexName, schema]) => ({
    IndexName: indexName,
    KeySchema: buildKeySchema(schema.key, schema.sortKey),
    Projection: { ProjectionType: "ALL" },
  }));
}

function buildAttributeDefinitions(params: {
  primaryKey: string;
  sortKey?: string;
  gsis?: GlobalSecondaryIndex[];
}): AttributeDefinition[] {
  const names = new Set<string>([params.primaryKey]);
  if (params.sortKey) {
    names.add(params.sortKey);
  }

  for (const gsi of params.gsis || []) {
    for (const key of gsi.KeySchema || []) {
      if (key.AttributeName) {
        names.add(key.AttributeName);
      }
    }
  }

  return Array.from(names).map((name) => ({
    AttributeName: name,
    AttributeType: "S",
  }));
}

function filterTableRegistry(tableRegistry: TableRegistry): TableRegistry {
  const only = getArgValues("only");
  if (only.length === 0) {
    return tableRegistry;
  }

  const selected: TableRegistry = {};
  for (const [logicalName, schema] of Object.entries(tableRegistry)) {
    if (only.includes(logicalName) || only.includes(schema.tableName)) {
      selected[logicalName] = schema;
    }
  }

  if (Object.keys(selected).length === 0) {
    throw new Error(
      `No tables matched --only=${only.join(",")}. Use logical names like socialProfiles,socialPosts.`
    );
  }

  return selected;
}

async function loadRegistry(): Promise<TableRegistry> {
  // Ensure CLI args affect runtime table-name generation in schema module.
  setSchemaEnvFromArgs();
  const schema = await import("../src/lib/Schema/tables");
  return filterTableRegistry(schema.tableRegistry as TableRegistry);
}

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
  hashKey: string;
  rangeKey?: string;
  gsis?: GlobalSecondaryIndex[];
}): Promise<void> {
  if (await tableExists(params.tableName)) {
    console.log(`Table exists, skipping: ${params.tableName}`);
    return;
  }

  await client.send(
    new CreateTableCommand({
      TableName: params.tableName,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: buildAttributeDefinitions({
        primaryKey: params.hashKey,
        sortKey: params.rangeKey,
        gsis: params.gsis,
      }),
      KeySchema: buildKeySchema(params.hashKey, params.rangeKey),
      GlobalSecondaryIndexes: params.gsis,
    })
  );

  await waitForActive(params.tableName);
  console.log(`Created table: ${params.tableName}`);
}

async function main() {
  const tableRegistry = await loadRegistry();

  console.log(`Creating Socil DynamoDB tables in region ${region}...`);
  console.log(
    "Resolved table names:",
    Object.fromEntries(Object.entries(tableRegistry).map(([name, schema]) => [name, schema.tableName]))
  );

  for (const [logicalName, schema] of Object.entries(tableRegistry)) {
    console.log(`Processing ${logicalName}...`);
    await createTable({
      tableName: schema.tableName,
      hashKey: schema.primaryKey,
      rangeKey: schema.sortKey,
      gsis: buildGsis(schema.indexes),
    });
  }

  console.log("Socil DynamoDB setup complete.");
}

main().catch((error) => {
  console.error("Failed to create Socil tables:", error);
  process.exit(1);
});

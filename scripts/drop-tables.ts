import {
  DeleteTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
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

type RuntimeTableSchema = {
  tableName: string;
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

async function waitUntilDeleted(tableName: string): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    if (!(await tableExists(tableName))) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new Error(`Timed out waiting for table ${tableName} to be deleted`);
}

async function dropTable(tableName: string): Promise<void> {
  if (!(await tableExists(tableName))) {
    console.log(`Table does not exist, skipping: ${tableName}`);
    return;
  }

  await client.send(new DeleteTableCommand({ TableName: tableName }));
  await waitUntilDeleted(tableName);
  console.log(`Dropped table: ${tableName}`);
}

function ensureConfirmed(): void {
  const hasYesFlag = process.argv.includes("--yes");
  if (hasYesFlag) {
    return;
  }

  console.error("Refusing to drop tables without confirmation.");
  console.error("Run again with --yes to confirm deletion.");
  process.exit(1);
}

async function main() {
  ensureConfirmed();

  const tableRegistry = await loadRegistry();
  const tableMap = Object.fromEntries(
    Object.entries(tableRegistry).map(([name, schema]) => [name, schema.tableName])
  );

  console.log(`Dropping Socil DynamoDB tables in region ${region}...`);
  console.log("Resolved table names:", tableMap);

  for (const [logicalName, schema] of Object.entries(tableRegistry)) {
    console.log(`Processing ${logicalName}...`);
    await dropTable(schema.tableName);
  }

  console.log("Socil DynamoDB table drop complete.");
}

main().catch((error) => {
  console.error("Failed to drop Socil tables:", error);
  process.exit(1);
});

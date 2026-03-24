import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "@/lib/dynamodb/client";

const DYNAMODB_REQUEST_TIMEOUT_MS = 12000;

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

export interface GetOptions {
  consistentRead?: boolean;
}

export interface QueryOptions {
  indexName?: string;
  filterExpression?: string;
  expressionAttributeNames?: Record<string, string>;
  expressionAttributeValues?: Record<string, unknown>;
  limit?: number;
}

export async function dbGet<T>(
  tableName: string,
  key: Record<string, unknown>,
  options?: GetOptions
): Promise<T | null> {
  try {
    const result = await withTimeout(
      docClient.send(
        new GetCommand({
          TableName: tableName,
          Key: key,
          ConsistentRead: options?.consistentRead,
        })
      ),
      DYNAMODB_REQUEST_TIMEOUT_MS,
      `[DynamoDB] Timeout reading ${tableName}`
    );
    return (result.Item as T) || null;
  } catch (error) {
    console.error(`[DynamoDB] Error getting from ${tableName}:`, error);
    return null;
  }
}

export async function dbPut<T extends Record<string, unknown>>(tableName: string, item: T): Promise<T> {
  try {
    await withTimeout(
      docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: item,
        })
      ),
      DYNAMODB_REQUEST_TIMEOUT_MS,
      `[DynamoDB] Timeout writing ${tableName}`
    );
    return item;
  } catch (error) {
    console.error(`[DynamoDB] Error putting to ${tableName}:`, error);
    throw error;
  }
}

export async function dbQuery<T>(
  tableName: string,
  keyConditionExpression: string,
  expressionAttributeValues: Record<string, unknown>,
  options?: QueryOptions
): Promise<T[]> {
  try {
    const result = await withTimeout(
      docClient.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: options?.indexName,
          KeyConditionExpression: keyConditionExpression,
          FilterExpression: options?.filterExpression,
          ExpressionAttributeNames: options?.expressionAttributeNames,
          ExpressionAttributeValues: expressionAttributeValues,
          Limit: options?.limit,
        })
      ),
      DYNAMODB_REQUEST_TIMEOUT_MS,
      `[DynamoDB] Timeout querying ${tableName}`
    );
    return (result.Items as T[]) || [];
  } catch (error) {
    console.error(`[DynamoDB] Error querying ${tableName}:`, error);
    throw error;
  }
}

export async function dbDelete(tableName: string, key: Record<string, unknown>): Promise<void> {
  try {
    await withTimeout(
      docClient.send(
        new DeleteCommand({
          TableName: tableName,
          Key: key,
        })
      ),
      DYNAMODB_REQUEST_TIMEOUT_MS,
      `[DynamoDB] Timeout deleting from ${tableName}`
    );
  } catch (error) {
    console.error(`[DynamoDB] Error deleting from ${tableName}:`, error);
    throw error;
  }
}

export async function getTenantAware<T extends { tenantId: string }>(
  tableName: string,
  key: Record<string, unknown>,
  tenantId: string
): Promise<T | null> {
  const item = await dbGet<T>(tableName, key);
  if (!item || item.tenantId !== tenantId) {
    return null;
  }
  return item;
}

export async function queryTenantAware<T extends { tenantId: string }>(
  tableName: string,
  keyConditionExpression: string,
  expressionAttributeValues: Record<string, unknown>,
  tenantId: string,
  options?: QueryOptions
): Promise<T[]> {
  const filterExpression = options?.filterExpression
    ? `(#tenantId = :tenantId) AND (${options.filterExpression})`
    : "#tenantId = :tenantId";

  const expressionAttributeNames = {
    "#tenantId": "tenantId",
    ...options?.expressionAttributeNames,
  };

  const allValues = {
    ...expressionAttributeValues,
    ":tenantId": tenantId,
  };

  return dbQuery<T>(tableName, keyConditionExpression, allValues, {
    ...options,
    filterExpression,
    expressionAttributeNames,
  });
}

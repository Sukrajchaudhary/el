import fs from "fs";
import path from "path";
import { AsyncLocalStorage } from "node:async_hooks";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../amplify/data/resource";

export type DataAuthMode = { kind: "jwt"; jwt: string } | { kind: "apiKey"; apiKey: string };

const authStorage = new AsyncLocalStorage<DataAuthMode>();
let configured = false;

export async function runWithDataAuth<T>(mode: DataAuthMode, fn: () => Promise<T>): Promise<T> {
  return authStorage.run(mode, fn);
}

function getDataAuth(): DataAuthMode {
  const mode = authStorage.getStore();
  if (!mode) {
    throw new Error("Amplify Data auth context missing. Wrap the handler with runWithDataAuth.");
  }
  return mode;
}

function loadOutputs(): Record<string, unknown> {
  const filePath = path.join(process.cwd(), "amplify_outputs.json");
  if (!fs.existsSync(filePath)) {
    throw new Error("Missing amplify_outputs.json. Run: npx ampx sandbox --once");
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
}

function ensureConfigured(): void {
  if (configured) {
    return;
  }
  Amplify.configure(loadOutputs());
  configured = true;
}

export function getAppsyncApiKeyFromOutputs(): string | undefined {
  try {
    const raw = loadOutputs();
    const data = raw.data as { api_key?: string } | undefined;
    return data?.api_key;
  } catch {
    return undefined;
  }
}

export function getAmplifyDataClient() {
  ensureConfigured();
  const auth = getDataAuth();
  if (auth.kind === "jwt") {
    return generateClient<Schema>({ authToken: auth.jwt });
  }
  return generateClient<Schema>({ authMode: "apiKey", authToken: auth.apiKey });
}

export function stripAmplifyModel<T extends Record<string, unknown>>(row: T | null | undefined): T | null {
  if (row == null) {
    return null;
  }
  const { __typename: _typename, ...rest } = row;
  return rest as T;
}

export function throwOnClientErrors(errors: readonly { message: string }[] | undefined, label: string): void {
  if (errors?.length) {
    throw new Error(`${label}: ${errors.map((e) => e.message).join("; ")}`);
  }
}
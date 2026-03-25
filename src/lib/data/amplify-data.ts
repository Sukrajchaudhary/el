import fs from "fs";
import path from "path";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../../amplify/data/resource";
import { getDataAuth } from "@/lib/data/auth-context";

export type AmplifyDataClient = ReturnType<typeof generateClient<Schema>>;

let configured = false;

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

/**
 * Server-side Amplify Data client. Requires `runWithDataAuth` (or equivalent) so Cognito JWT or API key is available.
 */
export function getAmplifyDataClient(): AmplifyDataClient {
  ensureConfigured();
  const auth = getDataAuth();
  if (auth.kind === "jwt") {
    return generateClient<Schema>({ authToken: auth.jwt });
  }
  // For API key auth, pass the key as authToken (Amplify interprets this as API key in apiKey mode)
  return generateClient<Schema>({ 
    authMode: "apiKey",
    authToken: auth.apiKey 
  });
}

export function stripAmplifyModel<T extends Record<string, unknown>>(row: T | null | undefined): T | null {
  if (row == null) {
    return null;
  }
  const { __typename: _t, ...rest } = row;
  return rest as T;
}

export function throwOnClientErrors(
  errors: readonly { message: string }[] | undefined,
  label: string
): void {
  if (errors?.length) {
    throw new Error(`${label}: ${errors.map((e) => e.message).join("; ")}`);
  }
}

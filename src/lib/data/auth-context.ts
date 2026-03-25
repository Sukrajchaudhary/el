import { AsyncLocalStorage } from "node:async_hooks";

export type DataAuthMode = { kind: "jwt"; jwt: string } | { kind: "apiKey"; apiKey: string };

const storage = new AsyncLocalStorage<DataAuthMode>();

export async function runWithDataAuth<T>(mode: DataAuthMode, fn: () => Promise<T>): Promise<T> {
  return storage.run(mode, fn);
}

export function getDataAuth(): DataAuthMode {
  const mode = storage.getStore();
  if (!mode) {
    throw new Error(
      "Amplify Data auth context missing. Wrap the handler with runWithDataAuth using a Cognito JWT or API key."
    );
  }
  return mode;
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

type KmsSdk = {
  KMSClient: new (args: { region: string }) => {
    send: (command: unknown) => Promise<{ CiphertextBlob?: Uint8Array; Plaintext?: Uint8Array }>;
  };
  EncryptCommand: new (input: { KeyId: string; Plaintext: Uint8Array }) => unknown;
  DecryptCommand: new (input: { CiphertextBlob: Uint8Array }) => unknown;
};

let kmsSdkPromise: Promise<KmsSdk | null> | null = null;
let kmsClientPromise: Promise<InstanceType<KmsSdk["KMSClient"]> | null> | null = null;

function getDynamicImporter(): ((moduleName: string) => Promise<unknown>) | null {
  try {
    return new Function("m", "return import(m)") as (moduleName: string) => Promise<unknown>;
  } catch {
    return null;
  }
}

async function loadKmsSdk(): Promise<KmsSdk | null> {
  if (!kmsSdkPromise) {
    kmsSdkPromise = (async () => {
      try {
        const moduleName = ["@aws-sdk", "client-kms"].join("/");
        const importer = getDynamicImporter();
        if (!importer) {
          return null;
        }

        const mod = (await importer(moduleName)) as unknown as KmsSdk;
        return mod;
      } catch {
        return null;
      }
    })();
  }

  return kmsSdkPromise;
}

async function getKmsClient(): Promise<InstanceType<KmsSdk["KMSClient"]> | null> {
  if (!kmsClientPromise) {
    kmsClientPromise = (async () => {
      const sdk = await loadKmsSdk();
      if (!sdk) {
        return null;
      }
      return new sdk.KMSClient({ region: process.env.AWS_REGION || "us-east-1" });
    })();
  }

  return kmsClientPromise;
}

function getKmsKeyId(): string | null {
  return process.env.SOCIAL_TOKENS_KMS_KEY_ID?.trim() || null;
}

function getFallbackKey(): Buffer {
  const seed =
    process.env.SOCIAL_TOKENS_FALLBACK_KEY?.trim() ||
    process.env.OAUTH_STATE_SECRET?.trim() ||
    "dev-insecure-fallback-key";
  return createHash("sha256").update(seed).digest();
}

function encryptWithFallback(token: string): string {
  const key = getFallbackKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf-8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aesgcm:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptWithFallback(encryptedToken: string): string {
  const parts = encryptedToken.split(":");
  if (parts.length !== 4 || parts[0] !== "aesgcm") {
    throw new Error("Invalid fallback encrypted token format");
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const key = getFallbackKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);

  return decrypted.toString("utf-8");
}

export async function encryptToken(token: string): Promise<string> {
  if (!token) {
    throw new Error("Cannot encrypt empty token");
  }

  const keyId = getKmsKeyId();
  if (!keyId) {
    return `plain:${Buffer.from(token, "utf-8").toString("base64")}`;
  }

  const sdk = await loadKmsSdk();
  const kmsClient = await getKmsClient();
  if (!sdk || !kmsClient) {
    return encryptWithFallback(token);
  }

  const result = await kmsClient.send(
    new sdk.EncryptCommand({
      KeyId: keyId,
      Plaintext: Buffer.from(token, "utf-8"),
    })
  );

  if (!result.CiphertextBlob) {
    throw new Error("KMS encryption returned empty ciphertext");
  }

  return `kms:${Buffer.from(result.CiphertextBlob).toString("base64")}`;
}

export async function decryptToken(encryptedToken: string): Promise<string> {
  if (!encryptedToken) {
    throw new Error("Cannot decrypt empty token");
  }

  if (encryptedToken.startsWith("plain:")) {
    return Buffer.from(encryptedToken.slice("plain:".length), "base64").toString("utf-8");
  }

  if (encryptedToken.startsWith("aesgcm:")) {
    return decryptWithFallback(encryptedToken);
  }

  const cipherTextB64 = encryptedToken.startsWith("kms:")
    ? encryptedToken.slice("kms:".length)
    : encryptedToken;

  const sdk = await loadKmsSdk();
  const kmsClient = await getKmsClient();
  if (!sdk || !kmsClient) {
    throw new Error("KMS SDK is unavailable and token requires KMS decryption");
  }

  const result = await kmsClient.send(
    new sdk.DecryptCommand({
      CiphertextBlob: Buffer.from(cipherTextB64, "base64"),
    })
  );

  if (!result.Plaintext) {
    throw new Error("KMS decryption returned empty plaintext");
  }

  return Buffer.from(result.Plaintext).toString("utf-8");
}

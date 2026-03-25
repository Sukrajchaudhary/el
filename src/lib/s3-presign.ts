import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

const must = (value: string | undefined, key: string): string => {
  const out = value?.trim()
  if (!out) throw new Error(`Missing env: ${key}`)
  return out
}

export function getS3Config() {
  // Keep these SERVER-ONLY (do NOT prefix with NEXT_PUBLIC_)
  const bucket = must(process.env.S3_BUCKET, "S3_BUCKET")
  const region = must(process.env.AWS_REGION, "AWS_REGION")
  return { bucket, region }
}

export function getS3Client() {
  const { region } = getS3Config()
  // Uses default AWS credential provider chain (IAM role in Amplify Hosting, env/CLI locally).
  return new S3Client({ region })
}

export async function presignPutObject(args: {
  key: string
  contentType: string
  expiresInSeconds?: number
}) {
  const { bucket } = getS3Config()
  const client = getS3Client()

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: args.key,
    ContentType: args.contentType,
  })

  const url = await getSignedUrl(client, command, {
    expiresIn: args.expiresInSeconds ?? 60,
  })

  return url
}

export async function presignGetObject(args: { key: string; expiresInSeconds?: number }) {
  const { bucket } = getS3Config()
  const client = getS3Client()

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: args.key,
  })

  const url = await getSignedUrl(client, command, {
    expiresIn: args.expiresInSeconds ?? 60,
  })

  return url
}


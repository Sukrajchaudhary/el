import { NextRequest, NextResponse } from "next/server"
import { v4 as uuidv4 } from "uuid"

import { jsonError, withSharedAuth } from "@/lib/auth-verify"
import { presignPutObject } from "@/lib/s3-presign"

function safeFilename(name: string) {
  const base = name.trim().slice(0, 120)
  return base.replace(/[^a-zA-Z0-9._-]+/g, "_")
}

export async function POST(req: NextRequest) {
  try {
    return await withSharedAuth(req, async (auth) => {
      const body = (await req.json()) as {
        filename?: string
        contentType?: string
      }

      const filename = typeof body.filename === "string" ? safeFilename(body.filename) : ""
      const contentType = typeof body.contentType === "string" ? body.contentType.trim() : ""

      if (!filename) {
        return NextResponse.json({ error: "filename is required" }, { status: 400 })
      }
      if (!contentType) {
        return NextResponse.json({ error: "contentType is required" }, { status: 400 })
      }

      const objectKey = `private/${auth.userId}/media/${uuidv4()}-${filename}`
      const url = await presignPutObject({
        key: objectKey,
        contentType,
        expiresInSeconds: 60,
      })

      return NextResponse.json({ key: objectKey, url }, { status: 200 })
    })
  } catch (error) {
    return jsonError(error, "Internal server error")
  }
}


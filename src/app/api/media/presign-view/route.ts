import { NextRequest, NextResponse } from "next/server"

import { jsonError, withSharedAuth } from "@/lib/auth-verify"
import { presignGetObject } from "@/lib/s3-presign"

export async function POST(req: NextRequest) {
  try {
    return await withSharedAuth(req, async (auth) => {
      const body = (await req.json()) as { key?: string }
      const key = typeof body.key === "string" ? body.key.trim() : ""

      if (!key) {
        return NextResponse.json({ error: "key is required" }, { status: 400 })
      }

      // Minimal safety: only allow users to presign within their own prefix.
      const prefix = `private/${auth.userId}/`
      if (!key.startsWith(prefix)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }

      const url = await presignGetObject({ key, expiresInSeconds: 60 })
      return NextResponse.json({ url }, { status: 200 })
    })
  } catch (error) {
    return jsonError(error, "Internal server error")
  }
}


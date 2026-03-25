import { fetchAuthSession } from "aws-amplify/auth"

type PresignUploadResponse = { key: string; url: string }

async function getAuthHeader(): Promise<string> {
  const session = await fetchAuthSession()
  const token = session.tokens?.idToken?.toString() || session.tokens?.accessToken?.toString()
  if (!token) throw new Error("No authentication token available")
  return `Bearer ${token}`
}

export async function uploadFileToPrivateS3(args: {
  file: File
}): Promise<{ key: string }> {
  const auth = await getAuthHeader()

  const presignRes = await fetch("/api/media/presign-upload", {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filename: args.file.name,
      contentType: args.file.type || "application/octet-stream",
    }),
  })

  if (!presignRes.ok) {
    const data = (await presignRes.json().catch(() => null)) as { error?: string } | null
    throw new Error(data?.error || `Failed to presign upload (${presignRes.status})`)
  }

  const presign = (await presignRes.json()) as PresignUploadResponse

  const putRes = await fetch(presign.url, {
    method: "PUT",
    headers: {
      "Content-Type": args.file.type || "application/octet-stream",
    },
    body: args.file,
  })

  if (!putRes.ok) {
    throw new Error(`Upload failed (${putRes.status})`)
  }

  return { key: presign.key }
}

export async function getPrivateS3ViewUrl(args: { key: string }): Promise<string> {
  const auth = await getAuthHeader()

  const res = await fetch("/api/media/presign-view", {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ key: args.key }),
  })

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(data?.error || `Failed to presign view (${res.status})`)
  }

  const data = (await res.json()) as { url: string }
  return data.url
}


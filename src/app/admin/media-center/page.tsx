"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { getCurrentUser, fetchAuthSession } from "aws-amplify/auth"
import { CustomAdminShell } from "@/components/custom-admin-shell"
import { configureAmplify } from "@/lib/amplify"
import { getPrivateS3ViewUrl, uploadFileToPrivateS3 } from "@/lib/media-upload"
import {
  Search,
  Upload,
  Filter,
  Image as ImageIcon,
  PlusCircle,
} from "lucide-react"
import { Copy as CopyIcon, Check } from "lucide-react"

const amplifySetup = configureAmplify()
const SESSION_BOOTSTRAP_TIMEOUT_MS = 10000

type MediaType = "Images" | "Videos" | "Documents"

type MediaItem = {
  id: string
  title: string
  type: MediaType
  sizeLabel: string
  addedLabel: string
  s3Key?: string
  viewUrl?: string
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs)
  })

  try {
    return await Promise.race([promise, timeoutPromise])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

function PlaceholderThumb({
  variant,
  viewUrl,
  title,
  onCopyUrl,
  copied,
}: {
  variant: "blue" | "indigo" | "sky" | "emerald" | "purple" | "amber"
  viewUrl?: string
  title?: string
  onCopyUrl?: () => void
  copied?: boolean
}) {
  const bg =
    variant === "blue"
      ? "from-blue-600 to-blue-400"
      : variant === "indigo"
        ? "from-indigo-600 to-indigo-400"
        : variant === "sky"
          ? "from-sky-600 to-sky-400"
          : variant === "emerald"
            ? "from-emerald-600 to-emerald-400"
            : variant === "purple"
              ? "from-purple-600 to-purple-400"
              : "from-amber-600 to-amber-400"

  return (
    <div className={`relative h-[200px] w-full overflow-hidden rounded-sm bg-gradient-to-br ${bg}`}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.22),transparent_55%)]" />
      {viewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={viewUrl}
          alt={title || "Media"}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}

      {viewUrl && onCopyUrl ? (
        <button
          type="button"
          onClick={onCopyUrl}
          className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-2 rounded-md bg-white/90 px-2.5 py-2 text-xs font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 hover:bg-white transition-all opacity-0 group-hover:opacity-100"
          aria-label="Copy URL"
          title="Copy URL"
        >
          {copied ? <Check className="size-4 text-emerald-600" /> : <CopyIcon className="size-4" />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy URL"}</span>
        </button>
      ) : null}

      {/* <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-slate-800">
        <ImageIcon className="size-3.5 text-slate-700" />
        Media Preview
      </div> */}
    </div>
  )
}

export default function MediaCenterPage() {
  const router = useRouter()
  const [loading, setLoading] = React.useState(true)
  const [email, setEmail] = React.useState("")
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [dragActive, setDragActive] = React.useState(false)

  const [query, setQuery] = React.useState("")
  const [mediaType, setMediaType] = React.useState<MediaType>("Images")

  const [items, setItems] = React.useState<MediaItem[]>([
    { id: "1", title: "DIGITAL MARKETING", type: "Images", sizeLabel: "2.4 MB", addedLabel: "Added: 5 days ago" },
    { id: "2", title: "BOOST YOUR ONLINE PRESENCE", type: "Images", sizeLabel: "2.1 MB", addedLabel: "Added: 5 days ago" },
    { id: "3", title: "SMARTER DECISIONS WITH AI & AUTOMATION", type: "Images", sizeLabel: "2.7 MB", addedLabel: "Added: 5 days ago" },
    { id: "4", title: "OPTIMIZE FOR SEO & ADS", type: "Images", sizeLabel: "1.9 MB", addedLabel: "Added: 5 days ago" },
    { id: "5", title: "BOOSTS SALES", type: "Images", sizeLabel: "2.3 MB", addedLabel: "Added: 5 days ago" },
    { id: "6", title: "GENERATES IDEAS", type: "Images", sizeLabel: "2.0 MB", addedLabel: "Added: 5 days ago" },
    { id: "7", title: "ElanceOne (Banner)", type: "Images", sizeLabel: "1.6 MB", addedLabel: "Added: 5 days ago" },
    { id: "8", title: "ElanceOne (Plano)", type: "Images", sizeLabel: "1.8 MB", addedLabel: "Added: 5 days ago" },
  ])

  const [uploading, setUploading] = React.useState(false)
  const [uploadError, setUploadError] = React.useState<string | null>(null)
  const [copiedId, setCopiedId] = React.useState<string | null>(null)

  const handleUploadClick = () => {
    fileInputRef.current?.click()
  }

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    const file = e.dataTransfer.files?.[0] ?? null
    if (file && file.type.startsWith("image/")) {
      void handleFileSelected(file)
    }
  }

  const handleFileSelected = async (file: File | null) => {
    if (!file) return
    setUploadError(null)
    setUploading(true)
    try {
      const { key } = await uploadFileToPrivateS3({ file })
      const viewUrl = await getPrivateS3ViewUrl({ key })

      const sizeLabel = `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      setItems((prev) => [
        {
          id: `${Date.now()}`,
          title: file.name,
          type: file.type.startsWith("image/") ? "Images" : "Documents",
          sizeLabel,
          addedLabel: "Added: just now",
          s3Key: key,
          viewUrl,
        },
        ...prev,
      ])
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const copyToClipboard = async (text: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }

    // Fallback for older browsers
    const ta = document.createElement("textarea")
    ta.value = text
    ta.style.position = "fixed"
    ta.style.left = "-9999px"
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    document.execCommand("copy")
    document.body.removeChild(ta)
  }

  React.useEffect(() => {
    if (!amplifySetup.ok) {
      router.replace("/")
      return
    }

    let cancelled = false

    const loadSession = async () => {
      try {
        await withTimeout(
          getCurrentUser(),
          SESSION_BOOTSTRAP_TIMEOUT_MS,
          `Session bootstrap timeout after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`
        )

        const session = await withTimeout(
          fetchAuthSession(),
          SESSION_BOOTSTRAP_TIMEOUT_MS,
          `Auth session timeout after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`
        )

        const userEmail =
          session.tokens?.idToken?.payload?.email?.toString() ?? "user@example.com"

        if (cancelled) return
        setEmail(userEmail)
      } catch {
        if (!cancelled) router.replace("/")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadSession()
    return () => {
      cancelled = true
    }
  }, [router])

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-600">Loading media...</p>
      </main>
    )
  }

  const q = query.trim().toLowerCase()
  const filtered = items.filter((it) => {
    const matchesQuery = !q || it.title.toLowerCase().includes(q)
    const matchesType = mediaType === it.type
    return matchesQuery && matchesType
  })

  const thumbs: Array<"blue" | "indigo" | "sky" | "emerald" | "purple" | "amber"> = [
    "indigo",
    "blue",
    "sky",
    "emerald",
    "purple",
    "amber",
  ]

  return (
    <CustomAdminShell email={email || ""}>
      <div className="w-full">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null
            void handleFileSelected(file)
            e.target.value = ""
          }}
        />

        <div className="mb-6 flex flex-col gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Media Library</h1>
            <p className="text-sm text-slate-600">Browse, preview and upload your media assets.</p>
          </div>

          <div className="w-full">
            <div
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className={`w-full rounded-lg border-2 border-dashed p-12 text-center transition-colors ${
                dragActive
                  ? "border-sky-500 bg-sky-50"
                  : "border-slate-300 bg-white"
              }`}
            >
              <div className="mb-4 flex justify-center">
                <div className="rounded-lg bg-slate-100 p-4">
                  <ImageIcon className="size-8 text-slate-400" />
                </div>
              </div>
              <p className="text-sm font-medium text-slate-900">
                Drag & drop files here, or{" "}
                <button
                  type="button"
                  onClick={handleUploadClick}
                  disabled={uploading}
                  className="text-sky-600 hover:text-sky-700 font-semibold transition-colors underline disabled:opacity-50"
                >
                  Browse
                </button>
              </p>
              <p className="mt-2 text-xs text-slate-500">
                image/jpg, image/jpeg, image/gif, image/png, image/webp, image/svg+xml
              </p>
            </div>

            {uploadError ? (
              <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {uploadError}
              </div>
            ) : null}
          </div>
        </div>

        <hr className="my-6 border-slate-200" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((it, idx) => {
            const variant = thumbs[idx % thumbs.length]
            return (
              <div
                key={it.id}
                className="group overflow-hidden rounded-sm border border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="p-2">
                  <PlaceholderThumb
                    variant={variant}
                    viewUrl={it.viewUrl}
                    title={it.title}
                    copied={copiedId === it.id}
                    onCopyUrl={
                      it.viewUrl
                        ? () => {
                            void (async () => {
                              await copyToClipboard(it.viewUrl as string)
                              setCopiedId(it.id)
                              window.setTimeout(() => setCopiedId((cur) => (cur === it.id ? null : cur)), 1200)
                            })()
                          }
                        : undefined
                    }
                  />
                </div>
                <div className="border-t border-slate-100 p-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">{it.title}</div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </CustomAdminShell>
  )
}


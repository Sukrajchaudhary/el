"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { getCurrentUser, fetchAuthSession } from "aws-amplify/auth"
import {
  ChevronDown,
  Search,
  Facebook,
  Instagram,
  Linkedin,
  Youtube,
  Music,
  FileText,
  Users,
  Info,
} from "lucide-react"

import { CustomAdminShell } from "@/components/custom-admin-shell"
import { configureAmplify } from "@/lib/amplify"

const amplifySetup = configureAmplify()
const SESSION_BOOTSTRAP_TIMEOUT_MS = 10000

type PlatformTab = "Original" | "Facebook" | "Instagram" | "TikTok" | "YouTube" | "LinkedIn"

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

interface PlatformOption {
  id: PlatformTab
  label: string
  icon: React.ReactNode
  bgColor: string
}

const platformOptions: PlatformOption[] = [
  {
    id: "Facebook",
    label: "Facebook",
    icon: <Facebook className="size-5" />,
    bgColor: "bg-blue-50 border-blue-200",
  },
  {
    id: "Instagram",
    label: "Instagram",
    icon: <Instagram className="size-5" />,
    bgColor: "bg-pink-50 border-pink-200",
  },
  {
    id: "TikTok",
    label: "TikTok",
    icon: <Music className="size-5" />,
    bgColor: "bg-gray-50 border-gray-200",
  },
  {
    id: "LinkedIn",
    label: "LinkedIn",
    icon: <Linkedin className="size-5" />,
    bgColor: "bg-blue-50 border-blue-200",
  },
  {
    id: "YouTube",
    label: "YouTube",
    icon: <Youtube className="size-5" />,
    bgColor: "bg-red-50 border-red-200",
  },
]

export default function CreatePostPage() {
  const router = useRouter()
  const [loading, setLoading] = React.useState(true)
  const [email, setEmail] = React.useState("")

  const [selectedGroup, setSelectedGroup] = React.useState("ElanceOne")
  const [searchQuery, setSearchQuery] = React.useState("")
  const [platformFilter, setPlatformFilter] = React.useState("All Platforms")
  const [activeTab, setActiveTab] = React.useState<PlatformTab>("Original")

  const [formData, setFormData] = React.useState({
    content: "",
    facebookOptions: {
      type: "Post" as const,
      shareToStory: false,
    },
    instagramOptions: {
      type: "Post" as const,
    },
    youtubeTitle: "",
    youtubePrivacy: "Public",
    youtubeVisibility: false,
    linkedinVisibility: "Public",
    documentTitle: "",
  })

  const [collaborators, setCollaborators] = React.useState<string[]>([])
  const [collaboratorInput, setCollaboratorInput] = React.useState("")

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
        <p className="text-slate-600">Loading...</p>
      </main>
    )
  }

  const handleAddCollaborator = () => {
    if (collaboratorInput.trim() && !collaborators.includes(collaboratorInput.trim())) {
      setCollaborators([...collaborators, collaboratorInput.trim()])
      setCollaboratorInput("")
    }
  }

  const handleRemoveCollaborator = (collaborator: string) => {
    setCollaborators(collaborators.filter((c) => c !== collaborator))
  }

  return (
    <CustomAdminShell email={email || ""}>
      <div className="w-full max-w-4xl">
        <h1 className="mb-6 text-2xl font-semibold text-slate-900">Your post</h1>

        {/* Group and Platform Selection */}
        <div className="mb-6 flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-600 mb-1">
              Select Group (optional):
            </label>
            <div className="relative">
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full appearance-none rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              >
                <option>ElanceOne</option>
                <option>Team A</option>
                <option>Team B</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            </div>
          </div>

          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-600 mb-1">Search Accounts</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full rounded-md border border-slate-200 bg-white pl-10 pr-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>

          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-600 mb-1">Platform</label>
            <div className="relative">
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="w-full appearance-none rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              >
                <option>All Platforms</option>
                <option>Facebook</option>
                <option>Instagram</option>
                <option>TikTok</option>
                <option>LinkedIn</option>
                <option>YouTube</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            </div>
          </div>
        </div>

        {/* Platform Icons */}
        <div className="mb-6 flex flex-wrap gap-3">
          {platformOptions.map((platform) => (
            <button
              key={platform.id}
              type="button"
              className={`flex size-12 items-center justify-center rounded-full border-2 transition-all hover:shadow-lg ${
                platform.id === "Facebook"
                  ? "border-blue-500 bg-blue-50 text-blue-600 hover:bg-blue-100"
                  : platform.id === "Instagram"
                    ? "border-pink-500 bg-pink-50 text-pink-600 hover:bg-pink-100"
                    : platform.id === "TikTok"
                      ? "border-gray-900 bg-gray-50 text-gray-900 hover:bg-gray-100"
                      : platform.id === "LinkedIn"
                        ? "border-blue-700 bg-blue-50 text-blue-700 hover:bg-blue-100"
                        : "border-red-600 bg-red-50 text-red-600 hover:bg-red-100"
              }`}
              title={platform.label}
            >
              {platform.icon}
            </button>
          ))}
        </div>

        {/* Content Tabs */}
        <div className="mb-6 border-b border-slate-200">
          <div className="flex gap-8 overflow-x-auto">
            <button
              onClick={() => setActiveTab("Original")}
              className={`px-1 py-3 font-medium text-sm border-b-2 transition-all whitespace-nowrap ${
                activeTab === "Original"
                  ? "text-sky-600 border-sky-600"
                  : "text-slate-600 border-transparent hover:text-slate-900"
              }`}
            >
              Original
            </button>
            {platformOptions.map((platform) => (
              <button
                key={platform.id}
                onClick={() => setActiveTab(platform.id)}
                className={`px-1 py-3 font-medium text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
                  activeTab === platform.id
                    ? platform.id === "Facebook"
                      ? "text-blue-600 border-blue-600"
                      : platform.id === "Instagram"
                        ? "text-pink-600 border-pink-600"
                        : platform.id === "TikTok"
                          ? "text-gray-900 border-gray-900"
                          : platform.id === "LinkedIn"
                            ? "text-blue-700 border-blue-700"
                            : "text-red-600 border-red-600"
                    : "text-slate-600 border-transparent hover:text-slate-900"
                }`}
              >
                <span
                  className={`${
                    activeTab === platform.id ? "" : "opacity-70"
                  }`}
                >
                  {platform.icon}
                </span>
                {platform.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-6">
          {/* Facebook Options */}
          {activeTab === "Facebook" && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Facebook className="size-5 text-blue-600" />
                Facebook page options
              </h2>

              <div className="flex gap-4">
                {["Post", "Reel", "Story", "Pre-recorded Livestream"].map((option) => (
                  <button
                    key={option}
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      formData.facebookOptions.type === option
                        ? "bg-blue-100 text-blue-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        facebookOptions: { ...prev.facebookOptions, type: option as any },
                      }))
                    }
                  >
                    {option}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.facebookOptions.shareToStory}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      facebookOptions: { ...prev.facebookOptions, shareToStory: e.target.checked },
                    }))
                  }
                  className="rounded border-slate-300"
                />
                <span className="text-sm text-slate-600">Share Post to Facebook Story</span>
              </label>
            </div>
          )}

          {/* Instagram Options */}
          {activeTab === "Instagram" && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Instagram className="size-5 text-pink-600" />
                Instagram Direct options
              </h2>

              <div className="flex gap-4">
                {["Post", "Reel", "Story"].map((option) => (
                  <button
                    key={option}
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      formData.instagramOptions.type === option
                        ? "bg-pink-100 text-pink-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        instagramOptions: { ...prev.instagramOptions, type: option as any },
                      }))
                    }
                  >
                    {option}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded border-slate-300"
                />
                <span className="text-sm text-slate-600">Share Post to Instagram Story</span>
              </label>
            </div>
          )}

          {/* YouTube Options */}
          {activeTab === "YouTube" && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Youtube className="size-5 text-red-600" />
                YouTube options
              </h2>

              <div className="flex gap-4">
                {["Video", "Pre-recorded Livestream"].map((option) => (
                  <button
                    key={option}
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      option === "Video" ? "bg-slate-100 text-slate-600" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Video or short title
                </label>
                <input
                  type="text"
                  value={formData.youtubeTitle}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, youtubeTitle: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  placeholder="Enter title..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Privacy configuration
                </label>
                <select className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100">
                  <option>Public</option>
                  <option>Unlisted</option>
                  <option>Private</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.youtubeVisibility}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, youtubeVisibility: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                <span className="text-sm text-slate-600">Made for kids</span>
              </label>
            </div>
          )}

          {/* LinkedIn Options */}
          {activeTab === "LinkedIn" && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Linkedin className="size-5 text-blue-700" />
                LinkedIn options
              </h2>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Visibility</label>
                <select className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100">
                  <option>Public</option>
                  <option>Connections only</option>
                  <option>Private</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Document Title
                </label>
                <input
                  type="text"
                  value={formData.documentTitle}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, documentTitle: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  placeholder="Document Title"
                />
              </div>
            </div>
          )}

          {/* Original Content */}
          {activeTab === "Original" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Post Content</label>
              <textarea
                value={formData.content}
                onChange={(e) => setFormData((prev) => ({ ...prev, content: e.target.value }))}
                placeholder="Write your post content here..."
                rows={8}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
            </div>
          )}

          {/* Collaborators Section */}
          <div className="border-t border-slate-200 pt-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Users className="size-5" />
              Collaborators
            </h3>

            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={collaboratorInput}
                onChange={(e) => setCollaboratorInput(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleAddCollaborator()
                  }
                }}
                placeholder="Tag collaborators on your post (up to 3)"
                className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
              <button
                type="button"
                onClick={handleAddCollaborator}
                className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 transition-colors"
              >
                Add
              </button>
            </div>

            {collaborators.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {collaborators.map((collaborator) => (
                  <div
                    key={collaborator}
                    className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700"
                  >
                    <Users className="size-3" />
                    {collaborator}
                    <button
                      type="button"
                      onClick={() => handleRemoveCollaborator(collaborator)}
                      className="ml-1 text-slate-500 hover:text-slate-700"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex gap-3 justify-end">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-md border border-slate-200 bg-white px-6 py-2 font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            className="rounded-md bg-sky-600 px-6 py-2 font-medium text-white hover:bg-sky-700 transition-colors"
          >
            Schedule Post
          </button>
        </div>
      </div>
    </CustomAdminShell>
  )
}

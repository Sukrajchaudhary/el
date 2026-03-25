"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { getCurrentUser, fetchAuthSession, signOut } from "aws-amplify/auth"
import Link from "next/link"
import {
  Plus,
  Search,
  ChevronDown,
  AlertTriangle,
  ExternalLink,
  Copy,
  CheckCircle2,
  X,
  Users,
  Clock3,
  Globe,
} from "lucide-react"

import { CustomAdminShell } from "@/components/custom-admin-shell"
import { configureAmplify } from "@/lib/amplify"

const amplifySetup = configureAmplify()
const SESSION_BOOTSTRAP_TIMEOUT_MS = 10000

type SocialPlatform =
  | "X"
  | "Facebook"
  | "LinkedIn"
  | "Instagram"
  | "TikTok"
  | "YouTube"

type ConnectedAccount = {
  id: string
  platform: SocialPlatform
  displayName: string
  addedLabel: string
}

const platformOptions: { id: SocialPlatform; icon: React.ReactNode }[] = [
  { id: "X", icon: <span className="font-bold text-[#1DA1F2]">X</span> },
  { id: "Facebook", icon: <span className="font-bold text-[#1877F2]">f</span> },
  { id: "LinkedIn", icon: <span className="font-bold text-[#0A66C2]">in</span> },
  { id: "Instagram", icon: <span className="font-bold text-[#E1306C]">ig</span> },
  { id: "TikTok", icon: <span className="font-bold text-[#111111]">♪</span> },
  { id: "YouTube", icon: <span className="font-bold text-[#FF0000]">YT</span> },
]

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

function formatFakeAdded(daysAgo: number) {
  return `Added: ${daysAgo} days ago`
}

export default function SocialAccountsPage() {
  const router = useRouter()
  const [loading, setLoading] = React.useState(true)
  const [email, setEmail] = React.useState("")

  const [query, setQuery] = React.useState("")
  const [platformFilter, setPlatformFilter] = React.useState<string>("All Platforms")

  const [accounts, setAccounts] = React.useState<ConnectedAccount[]>([
    { id: "1", platform: "X", displayName: "ElanceOne", addedLabel: formatFakeAdded(5) },
    { id: "2", platform: "Facebook", displayName: "elanceone", addedLabel: formatFakeAdded(5) },
    { id: "3", platform: "LinkedIn", displayName: "ElanceOne (Page)", addedLabel: formatFakeAdded(5) },
    { id: "4", platform: "Instagram", displayName: "elanceone", addedLabel: formatFakeAdded(5) },
    { id: "5", platform: "YouTube", displayName: "ElanceOne (Plano)", addedLabel: formatFakeAdded(5) },
  ])

  const [inviteOpen, setInviteOpen] = React.useState(false)
  const [addOpen, setAddOpen] = React.useState(false)
  const [addPlatform, setAddPlatform] = React.useState<SocialPlatform>("X")
  const [addName, setAddName] = React.useState("")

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

        if (cancelled) return
        const session = await withTimeout(
          fetchAuthSession(),
          SESSION_BOOTSTRAP_TIMEOUT_MS,
          `Auth session timeout after ${SESSION_BOOTSTRAP_TIMEOUT_MS}ms`
        )

        const userEmail =
          session.tokens?.idToken?.payload?.email?.toString() ?? "user@example.com"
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
        <p className="text-slate-600">Loading social accounts...</p>
      </main>
    )
  }

  const filtered = accounts.filter((acc) => {
    const q = query.trim().toLowerCase()
    const matchesQuery = !q || acc.displayName.toLowerCase().includes(q) || acc.platform.toLowerCase().includes(q)
    const matchesPlatform = platformFilter === "All Platforms" || acc.platform === platformFilter
    return matchesQuery && matchesPlatform
  })

  const activePlatformIcon = platformOptions.find((p) => p.id === addPlatform)?.icon

  const handleAddAccount = () => {
    const name = addName.trim() || `${addPlatform} Account`
    setAccounts((prev) => [
      {
        id: `${Date.now()}`,
        platform: addPlatform,
        displayName: name,
        addedLabel: formatFakeAdded(0),
      },
      ...prev,
    ])
    setAddOpen(false)
    setAddName("")
    setAddPlatform("X")
  }

  const SocialCardIcon = ({ platform }: { platform: SocialPlatform }) => {
    const opt = platformOptions.find((p) => p.id === platform)
    return (
      <div className="flex size-12 items-center justify-center rounded-full border border-slate-200 bg-white">
        {opt?.icon ?? <span className="text-slate-500">?</span>}
      </div>
    )
  }

  return (
    <CustomAdminShell email={email || ""}>
      <div className="w-full">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Social Accounts</h1>
            <p className="text-sm text-slate-600">Connect a social account you'd like to manage.</p>
          </div>

          <div className="flex flex-col gap-3 sm:items-end">
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center justify-center rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 transition-colors"
            >
              INVITE CLIENT TO ADD PROFILE
            </button>

            <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Search className="size-4" />
                </span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search profile by ID or name"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div className="relative">
                <select
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="h-9 w-full min-w-[180px] appearance-none rounded-md border border-slate-200 bg-white px-3 pr-9 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                >
                  <option>All Platforms</option>
                  {platformOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <ChevronDown className="size-4" />
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-6 rounded-md border border-slate-200 bg-white p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 rounded-sm bg-slate-900 px-3 py-2 text-white">
              <AlertTriangle className="size-5 text-amber-300" />
              <span className="text-sm">
                You have not configured X service.
              </span>
            </div>

            <button
              type="button"
              className="self-start rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 transition-colors"
              onClick={() => {
                // Placeholder for real “configure services” flow
                setAddOpen(true)
              }}
            >
              CONFIGURE SERVICES
            </button>
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Globe className="size-4 text-sky-600" />
            Connected accounts
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Plus className="size-4 mr-2" />
            Add account
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((acc) => (
            <div
              key={acc.id}
              className="group rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <SocialCardIcon platform={acc.platform} />
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              <div className="mt-3 text-sm font-semibold text-slate-900">{acc.displayName}</div>
              <div className="mt-1 text-xs text-slate-500">{acc.addedLabel}</div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {}}
                  className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Manage
                </button>
                <button
                  type="button"
                  onClick={() => {}}
                  className="rounded-md border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 transition-colors"
                  aria-label="Copy profile link"
                  title="Copy profile link"
                >
                  <Copy className="size-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Add-more card */}
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex min-h-[140px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-white p-4 text-slate-700 hover:border-sky-200 hover:bg-sky-50 transition-colors"
          >
            <Plus className="size-6 text-sky-600" />
            <div className="mt-3 text-sm font-semibold">Add more accounts</div>
          </button>
        </div>
      </div>

      {/* Invite modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="font-semibold text-slate-900">Invite client</div>
              <button
                type="button"
                className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
                onClick={() => setInviteOpen(false)}
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="px-4 py-4">
              <p className="text-sm text-slate-600">
                This is a UI placeholder. In the next step, connect it to your invite API.
              </p>
              <div className="mt-4">
                <label className="block text-xs font-semibold text-slate-700">Client email</label>
                <input
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  placeholder="name@email.com"
                />
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  onClick={() => setInviteOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rounded-md bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors"
                  onClick={() => setInviteOpen(false)}
                >
                  Send invite
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add account modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="font-semibold text-slate-900">Add account</div>
              <button
                type="button"
                className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
                onClick={() => setAddOpen(false)}
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="px-4 py-4">
              <div className="flex items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex size-8 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-800">
                  {activePlatformIcon}
                </div>
                <div className="text-sm font-semibold text-slate-900">Select platform & name</div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-slate-700">Platform</label>
                <select
                  value={addPlatform}
                  onChange={(e) => setAddPlatform(e.target.value as SocialPlatform)}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                >
                  {platformOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3">
                <label className="block text-xs font-semibold text-slate-700">Account name</label>
                <input
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  placeholder="e.g. elanceone"
                />
              </div>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rounded-md bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors"
                  onClick={handleAddAccount}
                >
                  Add account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </CustomAdminShell>
  )
}


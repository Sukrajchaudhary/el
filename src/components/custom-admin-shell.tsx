"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { signOut } from "aws-amplify/auth"
import {
  Menu,
} from "lucide-react"

import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import {
  customAdminCreatePostIcon,
  customAdminSidebarData,
} from "@/components/custom-admin-sidebar-data"

function CreatePostButton({ collapsed }: { collapsed: boolean }) {
  const router = useRouter()
  return (
    <button
      type="button"
      className="flex w-full items-center justify-between gap-3 rounded-md bg-[#00A8CC] px-3 py-2 text-sm font-semibold text-white hover:bg-[#0B7EA1] transition-colors"
      onClick={() => router.push("/admin/create-post")}
      title={collapsed ? customAdminSidebarData.createPostLabel : undefined}
    >
      <span className="flex items-center gap-2">
        {React.createElement(customAdminCreatePostIcon, { className: "size-4" })}
        {!collapsed && customAdminSidebarData.createPostLabel}
      </span>
    </button>
  )
}

function routeLabel(pathname: string) {
  if (pathname === "/" || pathname === "/admin") return "Dashboard"
  if (pathname.startsWith("/admin/create-post")) return "Create Post"
  if (pathname.startsWith("/admin/social-accounts")) return "Social Accounts"
  if (pathname.startsWith("/admin/media-center")) return "Media Center"
  return "Admin"
}

function SidebarContent({
  collapsed,
  onNavigate,
  pathname,
}: {
  collapsed: boolean
  onNavigate?: () => void
  pathname: string
}) {
  return (
    <div className="flex h-[100dvh] flex-col sticky top-0">
      <div className="flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
        <Link href="/admin" className="flex items-center gap-2" onClick={onNavigate}>
          {!collapsed ? (
            <span className="text-lg font-bold text-slate-900">
              <span className="tracking-widest">
                <span className="text-slate-900">So</span>
                <span className="text-[#00A8CC]">cial</span>
              </span>
            </span>
          ) : (
            <>
              {React.createElement(customAdminSidebarData.groups[0].items[0].icon, {
                className: "size-6 text-[#00A8CC]",
              })}
            </>
          )}
        </Link>
      </div>

      <nav className="flex-1 overflow-auto px-2 py-3">
        <div className="space-y-4">
          <div className="px-1">
            <CreatePostButton collapsed={collapsed} />
          </div>

          {customAdminSidebarData.groups.map((group, idx) => (
            <div key={`${group.title || "group"}-${idx}`} className="space-y-1">
              {group.title && !collapsed && (
                <div className="px-3 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {group.title}
                </div>
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                    const active = item.activeWhen?.some((p) => {
                      if (p === pathname) return true
                      // Treat `p` as a route prefix (e.g. `/admin` matches `/admin/clients`)
                      if (p && pathname.startsWith(`${p}/`)) return true
                      return false
                    }) ?? false

                  const itemClass = cn(
                    "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-sky-50 text-slate-900 ring-1 ring-sky-100 rounded-sm"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  )

                  if (item.disabled || !item.href) {
                    return (
                      <button
                        key={item.label}
                        type="button"
                        disabled
                        className={cn(
                          itemClass,
                          "cursor-not-allowed opacity-60 hover:bg-slate-50 hover:text-slate-700"
                        )}
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon className="size-5 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    )
                  }

                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={itemClass}
                    >
                      <Icon className="size-5 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>
    </div>
  )
}

export function CustomAdminShell({
  email,
  children,
}: {
  email: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const label = routeLabel(pathname)
  const isMobile = useIsMobile()

  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)

  React.useEffect(() => {
    if (!isMobile) return
    if (!mobileOpen) return

    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [isMobile, mobileOpen])

  const handleSignOut = async () => {
    await signOut()
    window.location.reload()
  }

  return (
    <div className="relative flex min-h-svh w-full bg-slate-50">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden border-r border-slate-200 bg-white md:flex md:flex-col transition-[width] duration-200 ease-in-out",
          sidebarCollapsed ? "w-16" : "w-[17rem]"
        )}
      >
        <SidebarContent
          collapsed={sidebarCollapsed}
          onNavigate={() => setMobileOpen(false)}
          pathname={pathname || ""}
        />
      </aside>

      {/* Mobile overlay + drawer */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/20 transition-opacity md:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={() => setMobileOpen(false)}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-[17rem] transform border-r border-slate-200 bg-white transition-transform duration-200 ease-in-out md:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <SidebarContent
          collapsed={false}
          onNavigate={() => setMobileOpen(false)}
          pathname={pathname || ""}
        />
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4">
          <div className="flex min-w-0 items-center gap-3">
            {isMobile ? (
              <button
                type="button"
                aria-label="Open sidebar"
                className="inline-flex items-center justify-center rounded-md p-2 text-[#00A8CC] hover:bg-sky-50 hover:text-[#0B7EA1] transition-colors"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="size-5" />
              </button>
            ) : (
              <button
                type="button"
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="inline-flex items-center justify-center rounded-md p-2 text-[#00A8CC] hover:bg-sky-50 hover:text-[#0B7EA1] transition-colors"
                onClick={() => setSidebarCollapsed((v) => !v)}
              >
                <Menu className="size-5" />
              </button>
            )}

            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Social
              </div>
              <div className="truncate text-sm font-medium text-slate-900">
                {label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden max-w-[16rem] truncate text-sm text-slate-600 sm:inline">
              {email}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  )
}


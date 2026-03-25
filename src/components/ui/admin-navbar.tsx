"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { signOut } from "aws-amplify/auth"

import { Button } from "@/components/ui/button"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { SidebarTrigger } from "@/components/ui/sidebar"

const routeLabel = (pathname: string) => {
  if (pathname === "/" || pathname === "/admin") return "Dashboard"
  if (pathname.startsWith("/admin/clients")) return "Clients"
  if (pathname.startsWith("/admin/browse-apps") || pathname.startsWith("/admin/apps")) return "Apps"
  return "Admin"
}

export function AdminNavbar({ email }: { email: string }) {
  const pathname = usePathname()
  const label = routeLabel(pathname)

  const handleSignOut = async () => {
    await signOut()
    window.location.reload()
  }

  return (
    <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger className="text-[#00A8CC] hover:bg-sky-50 hover:text-[#0B7EA1]" />
        <Breadcrumb>
          <BreadcrumbList className="min-w-0 text-slate-600">
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbLink
                href={pathname === "/" ? "/" : "/admin"}
                className="truncate text-slate-600 hover:text-slate-900"
              >
                Dashboard
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate text-slate-900">{label}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-3">
        <span className="hidden max-w-[16rem] truncate text-sm text-slate-600 sm:inline">{email}</span>
        <Button
          variant="ghost"
          onClick={() => void handleSignOut()}
          className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          Sign out
        </Button>
      </div>
    </header>
  )
}


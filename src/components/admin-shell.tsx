"use client"

import * as React from "react"

import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar"

import { AdminSidebar } from "@/components/admin-sidebar"
import { AdminNavbar } from "@/components/ui/admin-navbar"

export function AdminShell({
  email,
  children,
}: {
  email: string
  children: React.ReactNode
}) {
  return (
    <SidebarProvider defaultOpen>
      <div className="flex min-h-svh w-full">
        <AdminSidebar />
        <SidebarInset className="bg-slate-50">
          <div className="flex min-h-svh flex-1 flex-col">
            <AdminNavbar email={email} />
            <div className="flex-1 p-6">{children}</div>
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  )
}


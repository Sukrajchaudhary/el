"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { usePathname } from "next/navigation"
import { LayoutDashboard } from "lucide-react"
// import { AccountSettingsMenu } from "@/components/account-settings-menu"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
const nav = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
]

function navItemIsActive(pathname: string, url: string) {
  if (url === "/admin") {
    // In your app the admin shell is shown on both `/` and `/admin`,
    // so highlight the Dashboard item for both routes.
    return pathname === "/admin" || pathname === "/"
  }

  return pathname === url
}

export function AdminSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const { setOpenMobile, state } = useSidebar()

  return (
    <Sidebar collapsible="icon" className="border-r border-slate-200 bg-white" {...props}>
      <SidebarHeader className="h-16 flex items-start justify-start border-b border-slate-200">
        <Link
          href="/admin"
          className="flex h-full items-center gap-2 font-bold text-xl group-data-[collapsible=icon]:hidden"
        >
         <span className="ml-3 tracking-widest">
           <span className="text-slate-900">So</span>
           <span className="text-[#00A8CC]">cial</span>
         </span>
        </Link>
        <Link
          href="/admin"
          className="hidden group-data-[collapsible=icon]:flex h-10 w-10 items-center justify-center cursor-pointer"
        >
          <LayoutDashboard className="size-6 text-[#00A8CC]" />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    isActive={navItemIsActive(pathname, item.url)}
                    tooltip={item.title}
                    className={
                      navItemIsActive(pathname, item.url)
                        ? "bg-sky-50 text-slate-900 ring-1 ring-sky-100 rounded-sm w-full"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 text-sm font-medium w-full"
                    }
                    render={
                      <Link href={item.url} onClick={() => setOpenMobile(false)}>
                        <item.icon className="h-5 w-5" />
                        <span>{item.title}</span>
                      </Link>
                    }
                  />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-slate-200 p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            {/* <AccountSettingsMenu
              base="admin"
              sidebarCollapsed={state === "collapsed"}
              onNavigate={() => setOpenMobile(false)}
              triggerClassName={cn(
                "peer/menu-button flex w-full items-center gap-3 overflow-hidden rounded-md px-3 py-2 text-left text-sm font-medium text-[#E8E4DF] outline-none ring-sidebar-ring transition-all hover:bg-[#2A2621] hover:text-white focus-visible:ring-2 [&_svg]:size-5 [&_svg]:text-[#F5F5F5]",
                state === "collapsed" && "size-8 justify-center p-2",
              )}
            /> */}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}


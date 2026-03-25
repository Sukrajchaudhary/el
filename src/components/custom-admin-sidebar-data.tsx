import {
  LayoutDashboard,
  PlusCircle,
  PenSquare,
  Layers,
  Rss,
  CalendarDays,
  Image,
  Copy,
  UserCircle2,
  Clock3,
  PlugZap,
  HelpCircle,
} from "lucide-react"

import type { ComponentType } from "react"

export type CustomAdminSidebarItem = {
  label: string
  href?: string
  icon: ComponentType<{ className?: string }>
  /**
   * When present, this item will be highlighted for any pathname that matches.
   * (We keep this optional because many menu items are UI-only right now.)
   */
  activeWhen?: string[]
  disabled?: boolean
}

export type CustomAdminSidebarGroup = {
  title?: string
  items: CustomAdminSidebarItem[]
}

export const customAdminSidebarData: {
  createPostLabel: string
  groups: CustomAdminSidebarGroup[]
} = {
  createPostLabel: "CREATE POST",
  groups: [
    {
      items: [
        {
          label: "Dashboard",
          href: "/admin",
          icon: LayoutDashboard,
          activeWhen: ["/admin", "/"],
        },
      ],
    },
    {
      title: "Content",
      items: [
        { label: "Posts", icon: PenSquare, disabled: true },
        { label: "Bulk Posts", icon: Layers, disabled: true },
        { label: "RSS Campaigns", icon: Rss, disabled: true },
        { label: "Calendar", icon: CalendarDays, disabled: true },
        {
          label: "Media Library",
          href: "/admin/media-center",
          icon: Image,
          activeWhen: ["/admin/media-center"],
        },
        { label: "Templates", icon: Copy, disabled: true },
      ],
    },
    {
      title: "Configuration",
      items: [
        {
          label: "Social Accounts",
          href: "/admin/social-accounts",
          icon: UserCircle2,
          activeWhen: ["/admin/social-accounts"],
        },
        { label: "Posting Schedule", icon: Clock3, disabled: true },
        { label: "Webhooks", icon: PlugZap, disabled: true },
      ],
    },
    {
      items: [{ label: "Help Center", icon: HelpCircle, disabled: true }],
    },
  ],
}

export const customAdminCreatePostIcon = PlusCircle


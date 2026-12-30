"use client";

import {
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Hammer,
  Home,
  Inbox,
  LayoutGrid,
  MessageCircle,
  Settings,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { OcupaiMark, Wordmark } from "@/components/brand";
import { SkeletonShell } from "@/components/skeleton";
import { SpaceBackdrop } from "@/components/space-backdrop";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { hasOutstandingActions } from "@/lib/outstanding";
import { briefingQuery, conversationsQuery, tasksQuery } from "@/lib/queries";
import { isOperationalStaff } from "@/lib/roles";
import {
  isFlatsharesWorkspace,
  isMaintenanceWorkspace,
  isSupportedWorkspace,
} from "@/lib/workspace-mode";

function tabItems(kind?: string) {
  if (isSupportedWorkspace(kind)) {
    return [
      { href: "/home", labelKey: "tabs.home" as const, icon: Sparkles },
      { href: "/supported/rooms", labelKey: "supported.rooms" as const, icon: Building2 },
      { href: "/supported/placements", labelKey: "supported.placements" as const, icon: BookOpen },
      { href: "/supported/referrals", labelKey: "supported.referrals" as const, icon: Inbox },
      { href: "/more", labelKey: "tabs.more" as const, icon: LayoutGrid },
    ];
  }
  if (isFlatsharesWorkspace(kind)) {
    return [
      { href: "/home", labelKey: "tabs.home" as const, icon: Sparkles },
      { href: "/flatshares/rooms", labelKey: "flatshares.rooms" as const, icon: Building2 },
      { href: "/flatshares/tenancies", labelKey: "flatshares.tenancies" as const, icon: BookOpen },
      { href: "/flatshares/enquiries", labelKey: "flatshares.enquiries" as const, icon: Inbox },
      { href: "/more", labelKey: "tabs.more" as const, icon: LayoutGrid },
    ];
  }
  if (isMaintenanceWorkspace(kind)) {
    return [
      { href: "/home", labelKey: "tabs.home" as const, icon: Sparkles },
      { href: "/maintenance/issues", labelKey: "maintenance.issues" as const, icon: Hammer },
      { href: "/maintenance/work-orders", labelKey: "maintenance.workOrders" as const, icon: BookOpen },
      { href: "/maintenance/contractors", labelKey: "maintenance.contractors" as const, icon: Inbox },
      { href: "/more", labelKey: "tabs.more" as const, icon: LayoutGrid },
    ];
  }
  return [
    { href: "/home", labelKey: "tabs.home" as const, icon: Sparkles },
    { href: "/calendar", labelKey: "tabs.calendar" as const, icon: CalendarDays },
    { href: "/bookings", labelKey: "tabs.bookings" as const, icon: BookOpen },
    { href: "/inbox", labelKey: "tabs.inbox" as const, icon: Inbox },
    { href: "/more", labelKey: "tabs.more" as const, icon: LayoutGrid },
  ];
}

export function AppShell({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth();
  const { t } = useTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const staffRole = isOperationalStaff(session?.membership.role);
  const briefing = useQuery(briefingQuery(session?.organization.id, session?.token));
  const conversations = useQuery(conversationsQuery(session?.organization.id, session?.token));
  const tasks = useQuery(tasksQuery(session?.organization.id, session?.token));
  const showAttentionDot = hasOutstandingActions({
    briefing: briefing.data,
    conversations: conversations.data?.data,
    tasks: tasks.data?.data,
  });
  const unreadChats = (conversations.data?.data ?? []).filter(
    (row) => Boolean(row.hasUnread) || (row.unreadCount ?? 0) > 0,
  ).length;
  const inboxUnreadBadge = unreadChats > 0 ? (unreadChats > 99 ? "99+" : String(unreadChats)) : null;
  const items = staffRole
    ? [
        { href: "/staff", labelKey: "tabs.home" as const, icon: Sparkles },
        { href: "/staff/tasks", labelKey: "more.items.tasks" as const, icon: Hammer },
        { href: "/staff/notifications", labelKey: "more.items.alertsUpdates" as const, icon: Bell },
        { href: "/staff/profile", labelKey: "tabs.more" as const, icon: LayoutGrid },
      ]
    : tabItems(session?.organization.kind);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  useEffect(() => {
    if (!session || isLoading) return;
    if (!isOperationalStaff(session.membership.role)) return;
    const allowed =
      pathname.startsWith("/staff") || pathname.startsWith("/task") || pathname.startsWith("/profile");
    if (!allowed) router.replace("/staff");
  }, [isLoading, pathname, router, session]);

  if (isLoading || !session) {
    return (
      <div className="space-root">
        <SpaceBackdrop />
        <SkeletonShell />
      </div>
    );
  }

  return (
    <div className="space-root">
      <SpaceBackdrop />
      <aside className="sidebar fixed inset-y-0 left-0 z-20 hidden w-[260px] px-4 py-6 lg:flex lg:flex-col">
        <Link href="/home" className="mb-8 flex items-center gap-3 px-2">
          <OcupaiMark size={40} />
          <div>
            <Wordmark size={22} />
            <div className="mt-0.5 max-w-[150px] truncate text-xs text-[var(--text-muted)]">{session.organization.name}</div>
          </div>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/home" && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium tracking-wide ${active ? "bg-[var(--primary-muted)] text-[var(--mist)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
              >
                <Icon size={18} />
                {t(item.labelKey)}
                {item.href === "/inbox" && inboxUnreadBadge ? (
                  <span className="nav-unread" aria-label={`${inboxUnreadBadge} unread conversations`}>
                    {inboxUnreadBadge}
                  </span>
                ) : null}
              </Link>
            );
          })}
          <div className="mt-8 px-3 text-[11px] font-medium uppercase tracking-[2.8px] text-[var(--text-muted)]">Workspace</div>
          {[
            {
              href: "/properties",
              label: "Properties",
              icon: Home,
              active:
                pathname === "/properties" ||
                pathname.startsWith("/properties/") ||
                pathname.startsWith("/property/") ||
                pathname.startsWith("/property-calendar/"),
            },
            {
              href: "/tasks",
              label: "Tasks",
              icon: Hammer,
              active: pathname === "/tasks" || pathname.startsWith("/tasks/") || pathname.startsWith("/task/"),
            },
            {
              href: "/chat",
              label: "Ask Ocupai",
              icon: MessageCircle,
              active: pathname === "/chat" || pathname.startsWith("/chat/"),
            },
            {
              href: "/settings",
              label: "Settings",
              icon: Settings,
              active: pathname === "/settings" || pathname.startsWith("/settings/"),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium tracking-wide ${item.active ? "bg-[var(--primary-muted)] text-[var(--mist)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="relative z-10 lg:pl-[260px]">
        <header className="flex items-center justify-between px-4 pb-1 pt-4 lg:hidden">
          <div className="flex items-center gap-2">
            <OcupaiMark size={32} />
            <Wordmark size={20} />
          </div>
          {pathname === "/home" ? (
            <Link href="/alerts" className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]" aria-label="Alerts">
              <Bell size={18} />
              {showAttentionDot ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--danger)]" /> : null}
            </Link>
          ) : null}
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-3 lg:px-8 lg:pb-12 lg:pt-8">{children}</main>
      </div>

      <nav className="tabbar fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 px-1 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 lg:hidden">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/home" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium tracking-[0.4px] ${active ? "text-[var(--mist)]" : "text-[var(--text-muted)]"}`}
            >
              <span className="relative">
                <Icon size={20} />
                {item.href === "/inbox" && inboxUnreadBadge ? (
                  <span className="tab-unread" aria-label={`${inboxUnreadBadge} unread conversations`}>
                    {inboxUnreadBadge}
                  </span>
                ) : null}
              </span>
              {t(item.labelKey)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Link from "next/link";
import { SkeletonList } from "@/components/skeleton";
import { EmptyState, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { inboxStayPhase, type InboxStayPhase } from "@/lib/inbox-stay-phase";
import { channelLabel, useTranslation } from "@/lib/i18n";
import { ocupaiPropertyName } from "@/lib/property-name";
import { conversationsQuery } from "@/lib/queries";
import type { Conversation } from "@/lib/types";
import {
  isFlatsharesWorkspace,
  isMaintenanceWorkspace,
  isSupportedWorkspace,
} from "@/lib/workspace-mode";
import FlatshareEnquiriesPage from "../flatshares/enquiries/page";
import MaintenanceContractorsPage from "../maintenance/contractors/page";
import SupportedReferralsPage from "../supported/referrals/page";

export default function InboxPage() {
  const { session } = useAuth();
  if (isSupportedWorkspace(session?.organization.kind)) return <SupportedReferralsPage />;
  if (isFlatsharesWorkspace(session?.organization.kind)) return <FlatshareEnquiriesPage />;
  if (isMaintenanceWorkspace(session?.organization.kind)) return <MaintenanceContractorsPage />;
  return <InboxInner />;
}

function stayPhaseLabel(phase: InboxStayPhase) {
  switch (phase) {
    case "upcoming":
      return "Upcoming";
    case "in_house":
      return "In-house";
    case "checked_out":
      return "Checked out";
    case "cancelled":
      return "Cancelled";
    case "pending":
      return "Pending";
  }
}

function stayPhaseClass(phase: InboxStayPhase) {
  switch (phase) {
    case "in_house":
      return "bg-[rgba(34,197,94,0.18)] text-[#22C55E]";
    case "cancelled":
      return "bg-[rgba(239,68,68,0.18)] text-[#EF4444]";
    case "pending":
      return "bg-[rgba(245,158,11,0.2)] text-[#F59E0B]";
    case "checked_out":
      return "bg-[rgba(148,163,184,0.2)] text-[#94A3B8]";
    default:
      return "bg-[rgba(79,124,255,0.16)] text-[var(--primary)]";
  }
}

function InboxInner() {
  const { session } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery(conversationsQuery(session?.organization.id, session?.token));
  const rows = data?.data ?? [];
  const [search, setSearch] = useState("");
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) => {
      const guest = row.guest?.fullName?.toLowerCase() ?? "";
      const property = ocupaiPropertyName(row.property).toLowerCase();
      return guest.includes(query) || property.includes(query);
    });
  }, [rows, search]);

  const markUnread = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string; staffLastReadAt: string; unreadCount: number; hasUnread: boolean }>(
        `/api/conversations/${id}/unread`,
        { method: "POST", token: session?.token },
      ),
    onSuccess: (result) => {
      queryClient.setQueriesData<{ data: Conversation[] }>({ queryKey: ["conversations"] }, (current) =>
        current
          ? {
              ...current,
              data: current.data.map((row) =>
                row.id === result.id
                  ? {
                      ...row,
                      staffLastReadAt: result.staffLastReadAt,
                      unreadCount: result.unreadCount,
                      hasUnread: true,
                    }
                  : row,
              ),
            }
          : current,
      );
    },
    onError: (error: Error) => {
      window.alert(error.message || t("inbox.markUnread"));
    },
  });

  return (
    <div>
      <PageHeader title={t("inbox.title")} subtitle={t("inbox.subtitle")} />
      <div className="mb-3">
        <input
          className="field w-full"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("inbox.searchPlaceholder")}
        />
      </div>
      {isPending ? <SkeletonList rows={7} /> : null}
      {filteredRows.length === 0 && !isPending ? (
        <EmptyState title={search.trim() ? t("inbox.emptySearch") : t("inbox.empty")} />
      ) : null}
      {filteredRows.length ? (
        <div className="list-stack">
          {filteredRows.map((row) => {
            const name = row.guest?.fullName ?? t("common.guest");
            const unread = Boolean(row.hasUnread) || (row.unreadCount ?? 0) > 0;
            const unreadCount = Math.max(row.unreadCount ?? 1, 1);
            const needsYou = Boolean(row.needsHumanReply);
            const phase = needsYou ? null : inboxStayPhase(row.stay);
            const phaseLabel = needsYou
              ? "Needs you"
              : phase
                ? stayPhaseLabel(phase)
                : null;
            const initials = name
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase();
            return (
              <div key={row.id} className="list-row relative">
                <Link href={`/conversation/${row.id}`} className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="avatar">{initials || "?"}</div>
                  <div className="list-row-body min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className={`list-row-title ${unread ? "font-bold" : ""}`}>
                        {name}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div
                          className={`text-xs ${unread ? "font-semibold text-[var(--primary)]" : "text-[var(--text-muted)]"}`}
                        >
                          {row.lastMessageAt ? formatWhen(row.lastMessageAt) : ""}
                        </div>
                        {unread ? (
                          <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[11px] font-bold text-white">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="list-row-meta truncate">
                        {ocupaiPropertyName(row.property)}
                        {row.channel ? ` · ${channelLabel(row.channel)}` : ""}
                      </span>
                      {phaseLabel ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            needsYou
                              ? "bg-[rgba(245,158,11,0.2)] text-[#F59E0B]"
                              : phase
                                ? stayPhaseClass(phase)
                                : "bg-[rgba(79,124,255,0.16)] text-[var(--primary)]"
                          }`}
                        >
                          {phaseLabel}
                        </span>
                      ) : null}
                    </div>
                    <p className={`list-row-sub line-clamp-2 ${unread ? "font-semibold text-[var(--text)]" : ""}`}>
                      {row.lastMessagePreview}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm shrink-0"
                  title={t("inbox.markUnread")}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    markUnread.mutate(row.id);
                  }}
                >
                  {t("inbox.markUnread")}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

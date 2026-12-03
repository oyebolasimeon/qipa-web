"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { SkeletonList } from "@/components/skeleton";
import { EmptyState, PageHeader, StatusPill } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { stayUrgency } from "@/lib/inbox-stay-urgency";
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

function InboxInner() {
  const { session } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery(conversationsQuery(session?.organization.id, session?.token));
  const rows = data?.data ?? [];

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
      {isPending ? <SkeletonList rows={7} /> : null}
      {rows.length === 0 && !isPending ? <EmptyState title={t("inbox.empty")} /> : null}
      {rows.length ? (
        <div className="list-stack">
          {rows.map((row) => {
            const name = row.guest?.fullName ?? t("common.guest");
            const unread = Boolean(row.hasUnread) || (row.unreadCount ?? 0) > 0;
            const needsYou = Boolean(row.needsHumanReply);
            const urgency = stayUrgency(row.stay);
            const urgencyLabel = needsYou
              ? "Needs you"
              : urgency?.kind === "in_house"
                ? t("inbox.inHouse")
                : urgency?.kind === "days"
                  ? urgency.days === 1
                    ? t("inbox.dayToCheckIn")
                    : t("inbox.daysToCheckIn", { count: urgency.days })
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
                        {unread ? (
                          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[var(--primary)]" />
                        ) : null}
                        {name}
                      </div>
                      <div
                        className={`shrink-0 text-xs ${unread ? "font-semibold text-[var(--primary)]" : "text-[var(--text-muted)]"}`}
                      >
                        {row.lastMessageAt ? formatWhen(row.lastMessageAt) : ""}
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="list-row-meta truncate">
                        {ocupaiPropertyName(row.property)}
                        {row.channel ? ` · ${channelLabel(row.channel)}` : ""}
                      </span>
                      {urgencyLabel ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            needsYou
                              ? "bg-[rgba(245,158,11,0.2)] text-[#F59E0B]"
                              : urgency?.kind === "in_house"
                                ? "bg-[rgba(34,197,94,0.18)] text-[#22C55E]"
                                : "bg-[rgba(79,124,255,0.16)] text-[var(--primary)]"
                          }`}
                        >
                          {urgencyLabel}
                        </span>
                      ) : null}
                      {row.stay?.status ? <StatusPill>{row.stay.status}</StatusPill> : row.status ? <StatusPill>{row.status}</StatusPill> : null}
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

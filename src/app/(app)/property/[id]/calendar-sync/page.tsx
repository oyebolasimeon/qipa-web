"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SkeletonDetail } from "@/components/skeleton";
import { Button, ErrorBanner, Glass, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  FIELD_KEY,
  nightsBetween,
  PLATFORM_KEY,
  type CalendarDifference,
  type CalendarResyncResult,
  type CalendarSyncReport,
} from "@/lib/calendar-sync";
import { formatDate } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { canManageAutomations } from "@/lib/roles";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Glass className="mb-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint ? <p className="mb-3 mt-1 text-xs text-[var(--text-muted)]">{hint}</p> : <div className="mb-3" />}
      <div className="space-y-2">{children}</div>
    </Glass>
  );
}

export default function CalendarSyncPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const canSend = canManageAutomations(session?.membership.role);
  const queryKey = ["calendar-sync", id];
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const query = useQuery({
    queryKey,
    queryFn: () => apiRequest<CalendarSyncReport>(`/api/properties/${id}/calendar-sync`, { token: session?.token }),
    enabled: !!session?.token && !!id,
    refetchOnMount: "always",
  });

  const resync = useMutation({
    mutationFn: () =>
      apiRequest<CalendarResyncResult>(`/api/properties/${id}/calendar-sync`, {
        method: "POST",
        token: session?.token,
        body: {},
      }),
    onSuccess: (result) => {
      setError("");
      const lines = [t("calendarSync.resyncDone", { nights: result.pushedNights })];
      if (result.bookingsChecked) lines.push(t("calendarSync.resyncBookings", { count: result.bookingsChecked }));
      setNotice(lines.join(" "));
      // Channels apply the update a moment after it is accepted, so look again shortly.
      void queryClient.invalidateQueries({ queryKey });
      setTimeout(() => void queryClient.invalidateQueries({ queryKey }), 15_000);
    },
    onError: (err: Error) => {
      setNotice("");
      setError(`${t("calendarSync.resyncFailed")}: ${err.message}`);
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-3xl">
        <SkeletonDetail />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("calendarSync.title")} />
        <ErrorBanner message={`${t("calendarSync.loadFailed")}${query.error instanceof Error ? `: ${query.error.message}` : ""}`} />
        <Button onClick={() => void query.refetch()}>{t("calendarSync.check")}</Button>
      </div>
    );
  }

  const report = query.data;
  if (!report.linked) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("calendarSync.title")} />
        <Glass>
          <p className="text-sm text-[var(--text-secondary)]">{t("calendarSync.notLinked")}</p>
        </Glass>
      </div>
    );
  }

  const statusText =
    report.status === "IN_SYNC"
      ? t("calendarSync.statusInSync")
      : report.status === "NO_CHANNELS"
        ? t("calendarSync.statusNoChannels")
        : t("calendarSync.statusNeedsAttention");
  const statusColor =
    report.status === "IN_SYNC" ? "var(--success, #16a34a)" : report.status === "NO_CHANNELS" ? "var(--text-muted)" : "var(--accent)";
  const platformName = (platform: keyof typeof PLATFORM_KEY) => t(PLATFORM_KEY[platform]);

  const problemText = (problem: (typeof report.problems)[number]): string | null => {
    switch (problem) {
      case "NO_CHANNELS":
        return null; // already said by the status and the channels card
      case "CHANNEL_INACTIVE":
        return t("calendarSync.problemPaused");
      case "CHANNEL_NOT_ATTACHED":
        return t("calendarSync.problemNotAttached", { platforms: report.missing.map(platformName).join(", ") });
      case "CHANNEL_NOT_MAPPED":
        return t("calendarSync.problemNotMapped");
      case "LAST_PUSH_FAILED":
        return t("calendarSync.problemPushFailed", { message: report.lastPushError ?? "" });
    }
  };
  const problems = report.problems.map(problemText).filter((text): text is string => Boolean(text));

  const value = (difference: CalendarDifference, raw: number | boolean | null): string => {
    if (raw === null) return t("calendarSync.valueNotSet");
    if (difference.field === "availability") return raw ? t("calendarSync.valueOpen") : t("calendarSync.valueClosed");
    if (difference.field === "stopSell") return raw ? t("calendarSync.valueOn") : t("calendarSync.valueOff");
    return String(raw);
  };

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <PageHeader title={t("calendarSync.title")} subtitle={t("calendarSync.intro")} />
      <ErrorBanner message={error} />
      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-muted)] px-3 py-2 text-sm text-[var(--primary)]">
          {notice}
        </div>
      ) : null}

      <Glass className="mb-4">
        <div className="flex items-center gap-2 text-base font-semibold">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: statusColor }} />
          {statusText}
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {t("calendarSync.checked", { nights: nightsBetween(report.window.from, report.window.to) })}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {report.lastPushAt ? t("calendarSync.lastSent", { date: formatDate(report.lastPushAt) }) : t("calendarSync.neverSent")}
        </p>
      </Glass>

      <Section title={t("calendarSync.channelsTitle")}>
        {report.channels.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("calendarSync.noChannels")}</p>
        ) : (
          report.channels.map((channel) => {
            const ok = channel.active && channel.attached;
            return (
              <div key={channel.channelId} className="meta-line">
                <span className="font-semibold">{platformName(channel.platform)}</span>
                <span className={ok ? "text-[var(--primary)]" : "text-[var(--accent)]"}>
                  {ok ? t("calendarSync.channelActive") : t("calendarSync.channelPaused")}
                </span>
              </div>
            );
          })
        )}
      </Section>

      {problems.length ? (
        <Section title={t("calendarSync.problemsTitle")}>
          {problems.map((text) => (
            <p key={text} className="text-sm text-[var(--accent)]">
              {text}
            </p>
          ))}
        </Section>
      ) : null}

      <Section title={t("calendarSync.differencesTitle")} hint={t("calendarSync.differencesHint")}>
        {report.differenceCount === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("calendarSync.noDifferences")}</p>
        ) : (
          <>
            <div className="font-semibold">{t("calendarSync.differenceCount", { count: report.differenceCount })}</div>
            {report.opensNightCount > 0 ? (
              <p className="text-sm text-[var(--accent)]">{t("calendarSync.opensNightWarning", { count: report.opensNightCount })}</p>
            ) : null}
            {report.differences.map((difference) => (
              <div key={`${difference.date}-${difference.field}`} className="border-t border-[var(--border)] pt-2">
                <div className="text-sm">
                  {formatDate(difference.date)} · {t(FIELD_KEY[difference.field])}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {t("calendarSync.differenceRow", {
                    ocupai: value(difference, difference.ocupai),
                    channels: value(difference, difference.channels),
                  })}
                </div>
              </div>
            ))}
            {report.differenceCount > report.differences.length ? (
              <p className="text-xs text-[var(--text-muted)]">
                {t("calendarSync.showingFirst", { shown: report.differences.length, count: report.differenceCount })}
              </p>
            ) : null}
          </>
        )}
      </Section>

      <p className="mb-4 text-center text-xs text-[var(--text-muted)]">{t("calendarSync.autoNote")}</p>

      <div className="flex gap-3">
        <Button variant="ghost" className="flex-1" loading={query.isFetching && !resync.isPending} disabled={resync.isPending} onClick={() => void query.refetch()}>
          {query.isFetching ? t("calendarSync.checking") : t("calendarSync.check")}
        </Button>
        {canSend ? (
          <Button
            className="flex-1"
            loading={resync.isPending}
            disabled={report.status === "NO_CHANNELS"}
            onClick={() => {
              if (confirm(`${t("calendarSync.resyncConfirmTitle")}\n\n${t("calendarSync.resyncConfirmBody")}`)) {
                setNotice("");
                setError("");
                resync.mutate();
              }
            }}
          >
            {resync.isPending ? t("calendarSync.resyncing") : t("calendarSync.resync")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

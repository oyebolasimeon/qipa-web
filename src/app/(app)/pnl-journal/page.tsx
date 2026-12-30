"use client";

import { useQuery } from "@tanstack/react-query";
import { SkeletonKpis, SkeletonList } from "@/components/skeleton";
import { ErrorBanner, Glass, Kpi, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCurrency } from "@/lib/format";

type Month = {
  start?: string;
  label?: string;
  made?: number;
  spent?: number;
  kept?: number;
  revenue?: number;
  costs?: number;
  profit?: number;
  occupancy?: number;
  currency?: string;
};

type Journal = { currency?: string; months?: Month[] } | Month[];

function monthAmount(month: Month, key: "made" | "spent" | "kept") {
  if (key === "made") return month.made ?? month.revenue ?? 0;
  if (key === "spent") return month.spent ?? month.costs ?? 0;
  return month.kept ?? month.profit ?? 0;
}

export default function PnlJournalPage() {
  const { session } = useAuth();
  const query = useQuery({
    queryKey: ["pnl-journal", session?.organization.id],
    queryFn: () => apiRequest<Journal>("/api/pnl/journal", { token: session?.token }),
    enabled: !!session?.token,
  });
  const months = Array.isArray(query.data) ? query.data : query.data?.months ?? [];
  const currency = (!Array.isArray(query.data) && query.data?.currency) || months[0]?.currency || "GBP";

  if (query.isPending) {
    return (
      <div>
        <PageHeader title="P&L journal" subtitle="Revenue, costs and profit by month" />
        <SkeletonKpis count={3} />
        <SkeletonList rows={4} withAvatar={false} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="P&L journal" subtitle="Revenue, costs and profit by month" />
      {query.isError ? (
        <ErrorBanner message={query.error instanceof Error ? query.error.message : "Could not load the P&L journal."} />
      ) : null}
      {months[0] ? (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <Kpi label="Revenue" value={formatCurrency(monthAmount(months[0], "made"), currency)} />
          <Kpi label="Costs" value={formatCurrency(monthAmount(months[0], "spent"), currency)} />
          <Kpi label="Profit" value={formatCurrency(monthAmount(months[0], "kept"), currency)} />
        </div>
      ) : null}
      <div className="space-y-3">
        {months.map((month, index) => (
          <Glass key={month.start ?? index}>
            <div className="flex justify-between gap-3">
              <div className="font-semibold">
                {month.label ??
                  (month.start
                    ? new Date(`${month.start.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", {
                        month: "long",
                        year: "numeric",
                      })
                    : `Month ${index + 1}`)}
              </div>
              <div>{formatCurrency(monthAmount(month, "kept"), month.currency || currency)}</div>
            </div>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">
              In {formatCurrency(monthAmount(month, "made"), month.currency || currency)} · out{" "}
              {formatCurrency(monthAmount(month, "spent"), month.currency || currency)}
            </div>
          </Glass>
        ))}
      </div>
    </div>
  );
}

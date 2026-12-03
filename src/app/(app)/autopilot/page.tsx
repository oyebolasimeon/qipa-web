"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { SkeletonKpis, SkeletonList } from "@/components/skeleton";
import { Glass, Kpi, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type ProductMode = "OBSERVE" | "COPILOT" | "ASSISTED" | "AUTOPILOT";
type GuestReplyMode = "off" | "approve" | "auto";

type AutopilotSettings = {
  autonomyMode: ProductMode;
  assistantEnabled?: boolean;
  policies: Array<{
    id: string;
    intent: string;
    mode: ProductMode;
    minConfidence: number;
    riskLevel: string;
    enabled: boolean;
  }>;
  stats: {
    pendingApprovals: number;
    executedToday: number;
    propertiesMissingKnowledge?: number;
  };
};

function guestReplyModeFromAutonomy(mode: ProductMode | undefined): GuestReplyMode {
  if (!mode || mode === "OBSERVE") return "off";
  if (mode === "COPILOT") return "approve";
  return "auto";
}

function autonomyFromGuestReplyMode(mode: GuestReplyMode): ProductMode {
  if (mode === "off") return "OBSERVE";
  if (mode === "approve") return "COPILOT";
  return "ASSISTED";
}

/** Approval-before-send is opt-in (last). Default when enabling AI is Send automatically. */
const REPLY_OPTIONS: Array<{ id: GuestReplyMode; title: string; hint: string }> = [
  {
    id: "off",
    title: "Off",
    hint: "You reply to every guest message yourself. This is the default until you enable AI.",
  },
  {
    id: "auto",
    title: "Send automatically",
    hint: "Recommended when you turn AI on. Ocupai sends safe routine replies on its own. Riskier messages still wait for your approval.",
  },
  {
    id: "approve",
    title: "Ask before sending",
    hint: "Optional. Turn this on if you want to approve, edit, or decline every draft in Pending drafts before it goes to the guest.",
  },
];

export default function AutopilotPage() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["autopilot-settings", session?.organization.id],
    queryFn: () => apiRequest<AutopilotSettings>("/api/autopilot/settings", { token: session?.token }),
    enabled: !!session?.token,
  });
  const modeMutation = useMutation({
    mutationFn: (mode: ProductMode) =>
      apiRequest("/api/autopilot/mode", { method: "PATCH", token: session?.token, body: { mode } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["autopilot-settings"] }),
  });
  const policyMutation = useMutation({
    mutationFn: ({ intent, enabled }: { intent: string; enabled: boolean }) =>
      apiRequest(`/api/autopilot/policies/${intent}`, {
        method: "PATCH",
        token: session?.token,
        body: { enabled },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["autopilot-settings"] }),
  });
  const data = query.data;
  const guestReplyMode = guestReplyModeFromAutonomy(data?.autonomyMode);
  const assistantOn = guestReplyMode !== "off";
  const knowledgeGaps = data?.stats.propertiesMissingKnowledge ?? 0;

  if (query.isPending && !data) {
    return (
      <div>
        <PageHeader title="Autopilot" subtitle="Choose how Ocupai handles guest replies" />
        <SkeletonKpis count={2} />
        <SkeletonList rows={4} withAvatar={false} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Autopilot" subtitle="Choose how Ocupai handles guest replies" />
      <Glass className="mb-4">
        <div className="text-base font-semibold text-[var(--text)]">Guest replies</div>
        <div className="mt-1 text-sm text-[var(--text-secondary)]">
          Money, safety, and anything uncertain still come to you — even when automatic send is on.
        </div>
        <div className="mt-4 space-y-2">
          {REPLY_OPTIONS.map((option) => {
            const selected = guestReplyMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={modeMutation.isPending}
                onClick={() => modeMutation.mutate(autonomyFromGuestReplyMode(option.id))}
                className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                  selected
                    ? "border-[var(--mist)] bg-[color-mix(in_srgb,var(--mist)_12%,transparent)]"
                    : "border-[var(--border)] bg-[var(--surface-elevated)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-block h-4 w-4 rounded-full border-2 ${
                      selected ? "border-[var(--mist)] bg-[var(--mist)]" : "border-[var(--border)]"
                    }`}
                  />
                  <span
                    className={`text-sm font-semibold ${
                      selected ? "text-[var(--mist)]" : "text-[var(--text)]"
                    }`}
                  >
                    {option.title}
                  </span>
                </div>
                <p className="mt-1 pl-7 text-sm text-[var(--text-secondary)]">{option.hint}</p>
              </button>
            );
          })}
        </div>
        {guestReplyMode === "approve" ? (
          <Link href="/pending-drafts" className="mt-3 inline-block text-sm font-semibold text-[var(--mist)]">
            Open pending drafts to approve or edit
          </Link>
        ) : null}
      </Glass>
      {assistantOn && knowledgeGaps > 0 ? (
        <Glass className="mb-4">
          <div className="text-sm text-[var(--text-secondary)]">
            {knowledgeGaps} listing(s) have no property knowledge yet. Add WiFi, access, and parking
            details so Ocupai can answer safely.
          </div>
        </Glass>
      ) : null}
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Kpi label="Auto actions today" value={String(data?.stats.executedToday ?? 0)} />
        <Kpi label="Waiting on you" value={String(data?.stats.pendingApprovals ?? 0)} />
      </div>
      {(data?.stats.pendingApprovals ?? 0) > 0 ? (
        <Link href="/pending-drafts" className="mb-4 inline-block text-sm font-semibold text-[var(--mist)]">
          Review pending drafts
        </Link>
      ) : null}
      {assistantOn && (data?.policies ?? []).length ? (
        <div className="list-stack">
          {(data?.policies ?? []).map((policy) => (
            <div key={policy.id} className="list-row">
              <div className="list-row-body">
                <div className="list-row-title">{policy.intent.replace(/_/g, " ")}</div>
                <div className="list-row-meta">
                  confidence {Math.round(policy.minConfidence * 100)}% · {policy.riskLevel}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  policyMutation.mutate({ intent: policy.intent, enabled: !policy.enabled })
                }
                className={`filter-chip ${policy.enabled ? "on" : ""}`}
              >
                {policy.enabled ? "On" : "Off"}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

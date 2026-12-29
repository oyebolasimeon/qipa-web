"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { SkeletonDetail } from "@/components/skeleton";
import { Button, ErrorBanner, Field, FormDropdown, FormSelect, Glass, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import {
  buildLimitsUpdate,
  countSyncResults,
  limitsDraftFrom,
  pmsLabel,
  type PriceLabsListing,
  type PriceLabsMode,
  type PriceLabsStatus,
  type PriceLabsSyncResult,
  type PriceProposalGroup,
} from "@/lib/pricelabs";
import { canManagePricing } from "@/lib/roles";

const STATUS_KEY = ["pricelabs"];
const PROPOSALS_KEY = ["pricelabs-proposals"];

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function Notice({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mb-4 whitespace-pre-line rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-muted)] px-3 py-2 text-sm text-[var(--primary)]">
      {message}
    </div>
  );
}

export default function PriceLabsPage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const token = session?.token;
  const canEdit = canManagePricing(session?.membership.role);
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => apiRequest<PriceLabsStatus>("/api/pricelabs", { token }),
    enabled: !!token && canEdit,
    refetchOnMount: "always",
  });
  const connected = status.data?.connected === true;
  const proposals = useQuery({
    queryKey: PROPOSALS_KEY,
    queryFn: () => apiRequest<PriceProposalGroup[]>("/api/pricelabs/proposals", { token }),
    enabled: !!token && canEdit && connected,
    refetchOnMount: "always",
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    void queryClient.invalidateQueries({ queryKey: PROPOSALS_KEY });
  };
  const applyStatus = (data: PriceLabsStatus) => {
    queryClient.setQueryData(STATUS_KEY, data);
    void queryClient.invalidateQueries({ queryKey: PROPOSALS_KEY });
  };
  const fail = (title: string) => (err: unknown) => {
    setNotice("");
    setError(`${title}: ${errorText(err)}`);
  };

  const connect = useMutation({
    mutationFn: () =>
      apiRequest<PriceLabsStatus>("/api/pricelabs/connect", { method: "POST", token, body: { apiKey: apiKey.trim() } }),
    onSuccess: (data) => {
      setApiKey("");
      setError("");
      applyStatus(data);
    },
    onError: fail(t("priceLabs.connectFailed")),
  });

  const sync = useMutation({
    mutationFn: () =>
      apiRequest<{ results: PriceLabsSyncResult[]; status: PriceLabsStatus }>("/api/pricelabs/sync", {
        method: "POST",
        token,
        body: {},
      }),
    onSuccess: ({ results, status: next }) => {
      applyStatus(next);
      setError("");
      if (!results.length) {
        setNotice(t("priceLabs.syncNothingLinked"));
        return;
      }
      const problems = results.filter((r) => (r.status === "skipped" || r.status === "error") && r.message);
      setNotice(
        [t("priceLabs.syncSummary", countSyncResults(results)), ...problems.map((r) => `${r.propertyName}: ${r.message}`)].join(
          "\n\n",
        ),
      );
    },
    onError: fail(t("priceLabs.syncFailed")),
  });

  const channelPricing = useMutation({
    mutationFn: (input: { propertyId?: string; priceLabsSends: boolean }) =>
      apiRequest<PriceLabsStatus>(
        input.propertyId
          ? `/api/pricelabs/properties/${input.propertyId}/channel-pricing`
          : "/api/pricelabs/channel-pricing",
        { method: "PUT", token, body: { priceLabsSends: input.priceLabsSends } },
      ),
    onSuccess: (data) => {
      applyStatus(data);
      setError("");
    },
    onError: fail(t("priceLabs.handoffFailed")),
  });

  const disconnect = useMutation({
    mutationFn: () => apiRequest<PriceLabsStatus>("/api/pricelabs/connection", { method: "DELETE", token }),
    onSuccess: (data) => {
      queryClient.setQueryData(STATUS_KEY, data);
      queryClient.setQueryData(PROPOSALS_KEY, []);
      setNotice("");
      setError("");
    },
    onError: fail(t("priceLabs.disconnectFailed")),
  });

  if (!canEdit) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("priceLabs.title")} subtitle={t("priceLabs.subtitle")} />
      </div>
    );
  }
  if (status.isPending) {
    return (
      <div className="mx-auto max-w-3xl">
        <SkeletonDetail />
      </div>
    );
  }

  const data = status.data;

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <PageHeader title={t("priceLabs.title")} subtitle={t("priceLabs.subtitle")} />
      <ErrorBanner message={error || (status.isError ? errorText(status.error) : "")} />
      <Notice message={notice} />

      {data ? (
        <Glass className="mb-4">
          <h2 className="text-base font-semibold">{t("priceLabs.handoffTitle")}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("priceLabs.handoffHint")}</p>
          {data.channexKey ? (
            <div className="mt-3">
              <div className="text-xs text-[var(--text-muted)]">{t("priceLabs.savedKeyLabel")}</div>
              <p className="mt-1 break-all rounded-xl bg-[var(--surface)] px-3 py-2 font-mono text-sm">{data.channexKey}</p>
              <div className="mt-2">
                <Button
                  className="w-full"
                  onClick={() => {
                    void navigator.clipboard.writeText(data.channexKey ?? "");
                    setNotice(t("priceLabs.savedKeyCopied"));
                  }}
                >
                  {t("priceLabs.savedKeyCopy")}
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[var(--text-muted)]">{t("priceLabs.savedKeyMissing")}</p>
          )}
          {(data.channelProperties ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">{t("priceLabs.handoffEmpty")}</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {(data.channelProperties ?? []).map((property) => (
                  <li key={property.id} className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <div className="text-sm font-medium">{property.name}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {property.priceLabsSends ? t("priceLabs.handoffOn") : t("priceLabs.handoffOff")}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={property.priceLabsSends}
                      disabled={channelPricing.isPending}
                      onChange={(event) =>
                        channelPricing.mutate({ propertyId: property.id, priceLabsSends: event.target.checked })
                      }
                    />
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Button
                  className="w-full"
                  loading={channelPricing.isPending}
                  onClick={() =>
                    channelPricing.mutate({
                      priceLabsSends: !(data.channelProperties ?? []).every((property) => property.priceLabsSends),
                    })
                  }
                >
                  {(data.channelProperties ?? []).every((property) => property.priceLabsSends)
                    ? t("priceLabs.handoffAllOff")
                    : t("priceLabs.handoffAllOn")}
                </Button>
              </div>
            </>
          )}
        </Glass>
      ) : null}

      {data && !data.connected ? (
        <Glass className="mb-4">
          <h2 className="text-base font-semibold">{t("priceLabs.connectTitle")}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("priceLabs.connectIntro")}</p>
          <p className="mb-3 mt-2 text-xs text-[var(--text-muted)]">{t("priceLabs.apiKeyHowTo")}</p>
          <Field
            label={t("priceLabs.apiKeyLabel")}
            type="password"
            value={apiKey}
            placeholder={t("priceLabs.apiKeyPlaceholder")}
            autoComplete="off"
            onChange={setApiKey}
          />
          <div className="mt-3">
            <Button
              className="w-full"
              loading={connect.isPending}
              disabled={apiKey.trim().length < 10}
              onClick={() => {
                setError("");
                connect.mutate();
              }}
            >
              {t("priceLabs.connect")}
            </Button>
          </div>
        </Glass>
      ) : null}

      {data?.connected ? (
        <>
          <Glass className="mb-4">
            <div className="text-base font-semibold">
              {data.status === "ACTIVE" ? t("priceLabs.connected") : t("priceLabs.needsAttention")}
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {data.lastSyncAt ? t("priceLabs.lastSync", { date: formatDate(data.lastSyncAt) }) : t("priceLabs.neverSynced")}
            </p>
            {data.lastError ? <p className="mt-1 text-sm text-[var(--accent)]">{data.lastError}</p> : null}
            <div className="mt-4 flex gap-3">
              <Button
                className="flex-1"
                loading={sync.isPending}
                onClick={() => {
                  setNotice("");
                  setError("");
                  sync.mutate();
                }}
              >
                {sync.isPending ? t("priceLabs.syncing") : t("priceLabs.syncNow")}
              </Button>
              <Button
                variant="danger-ghost"
                loading={disconnect.isPending}
                onClick={() => {
                  if (confirm(`${t("priceLabs.disconnectTitle")}\n\n${t("priceLabs.disconnectBody")}`)) disconnect.mutate();
                }}
              >
                {t("priceLabs.disconnect")}
              </Button>
            </div>
          </Glass>

          {(proposals.data ?? []).length ? (
            <div className="mb-2">
              <h2 className="text-base font-semibold">{t("priceLabs.pendingTitle")}</h2>
              <p className="mb-3 mt-1 text-xs text-[var(--text-muted)]">{t("priceLabs.pendingHint")}</p>
              {(proposals.data ?? []).map((group) => (
                <PendingCard
                  key={group.propertyId}
                  group={group}
                  onChanged={refreshAll}
                  onNotice={(message) => {
                    setError("");
                    setNotice(message);
                  }}
                  onError={(message) => {
                    setNotice("");
                    setError(message);
                  }}
                />
              ))}
            </div>
          ) : null}

          <h2 className="mt-2 text-base font-semibold">{t("priceLabs.listingsTitle")}</h2>
          <p className="mb-3 mt-1 text-xs text-[var(--text-muted)]">{t("priceLabs.listingsHint")}</p>
          {data.listings.length === 0 ? (
            <Glass>
              <p className="text-sm text-[var(--text-secondary)]">{t("priceLabs.noListings")}</p>
            </Glass>
          ) : (
            data.listings.map((listing) => (
              <ListingCard
                key={`${listing.pms}|${listing.id}`}
                listing={listing}
                properties={data.properties}
                token={token}
                onStatus={(next) => {
                  setError("");
                  applyStatus(next);
                }}
                onNotice={(message) => {
                  setError("");
                  setNotice(message);
                }}
                onError={(message) => {
                  setNotice("");
                  setError(message);
                }}
              />
            ))
          )}
        </>
      ) : null}
    </div>
  );
}

function PendingCard({
  group,
  onChanged,
  onNotice,
  onError,
}: {
  group: PriceProposalGroup;
  onChanged: () => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const token = session?.token;
  const currency = group.currency ?? "GBP";

  const resolve = useMutation({
    mutationFn: (action: "APPROVE" | "REJECT") =>
      apiRequest<{ resolved: number; skipped?: number; pushError?: string | null }>("/api/pricelabs/proposals/resolve", {
        method: "POST",
        token,
        body: { propertyId: group.propertyId, action },
      }),
    onSuccess: (result, action) => {
      onChanged();
      if (action === "REJECT") {
        onNotice(t("priceLabs.rejectedBody"));
        return;
      }
      const base = result.skipped
        ? t("priceLabs.approvedSkipped", { count: result.resolved, skipped: result.skipped })
        : t("priceLabs.approvedBody", { count: result.resolved });
      onNotice(result.pushError ? `${base}\n\n${t("priceLabs.pushFailed", { message: result.pushError })}` : base);
    },
    onError: (err) => onError(`${t("priceLabs.resolveFailed")}: ${errorText(err)}`),
  });

  return (
    <Glass className="mb-4">
      <div className="font-semibold">{group.propertyName}</div>
      <p className="text-xs text-[var(--text-muted)]">
        {t("priceLabs.pendingRange", {
          count: group.pendingCount,
          from: formatDate(group.firstDate),
          to: formatDate(group.lastDate),
        })}
        {group.averageChangePercent != null
          ? ` · ${t("priceLabs.pendingAverage", {
              percent: `${group.averageChangePercent > 0 ? "+" : ""}${group.averageChangePercent}`,
            })}`
          : ""}
      </p>
      <div className="mt-3 border-t border-[var(--border)]">
        {group.items.map((item) => (
          <div key={item.id} className="meta-line border-b border-[var(--border)] py-1.5 text-sm">
            <span>{formatDate(item.date)}</span>
            <span className="text-[var(--text-muted)]">
              {item.currentRate != null ? formatCurrency(item.currentRate, currency) : "—"}
              {"  →  "}
              <strong className="text-[var(--text)]">{formatCurrency(item.proposedRate, currency)}</strong>
            </span>
          </div>
        ))}
      </div>
      {group.pendingCount > group.items.length ? (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          {t("priceLabs.pendingMore", { shown: group.items.length, count: group.pendingCount })}
        </p>
      ) : null}
      <div className="mt-4 flex gap-3">
        <Button variant="ghost" className="flex-1" disabled={resolve.isPending} onClick={() => resolve.mutate("REJECT")}>
          {t("priceLabs.rejectAll")}
        </Button>
        <Button className="flex-1" loading={resolve.isPending} onClick={() => resolve.mutate("APPROVE")}>
          {t("priceLabs.approveAll")}
        </Button>
      </div>
    </Glass>
  );
}

function ListingCard({
  listing,
  properties,
  token,
  onStatus,
  onNotice,
  onError,
}: {
  listing: PriceLabsListing;
  properties: Array<{ id: string; name: string }>;
  token?: string;
  onStatus: (status: PriceLabsStatus) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const link = listing.link;
  const currency = listing.currency ?? "GBP";
  const money = (value: number | null) => (value == null ? t("priceLabs.notSet") : formatCurrency(value, currency));

  const [propertyId, setPropertyId] = useState(listing.suggestedPropertyId ?? "");
  const [limits, setLimits] = useState(limitsDraftFrom(listing));
  useEffect(() => {
    setLimits(limitsDraftFrom(listing));
  }, [listing.base, listing.min, listing.max]);

  const request = (path: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown) =>
    apiRequest<PriceLabsStatus>(`/api/pricelabs/properties/${path}`, { method, token, body });

  const linkMutation = useMutation({
    mutationFn: () => request(`${propertyId}/link`, "POST", { listingId: listing.id, pms: listing.pms, mode: listing.defaultMode }),
    onSuccess: onStatus,
    onError: (err) => onError(`${t("priceLabs.linkFailed")}: ${errorText(err)}`),
  });
  const update = useMutation({
    mutationFn: (body: { mode?: PriceLabsMode; requireApproval?: boolean }) => request(link?.propertyId ?? "", "PATCH", body),
    onSuccess: onStatus,
    onError: (err) => onError(`${t("priceLabs.updateFailed")}: ${errorText(err)}`),
  });
  const unlink = useMutation({
    mutationFn: () => request(link?.propertyId ?? "", "DELETE"),
    onSuccess: onStatus,
    onError: (err) => onError(`${t("priceLabs.unlinkFailed")}: ${errorText(err)}`),
  });
  const saveLimits = useMutation({
    mutationFn: (body: { base?: number; min?: number; max?: number }) => request(`${link?.propertyId ?? ""}/limits`, "PUT", body),
    onSuccess: (next) => {
      onStatus(next);
      onNotice(t("priceLabs.limitsSaved"));
    },
    onError: (err) => onError(`${t("priceLabs.limitsFailed")}: ${errorText(err)}`),
  });

  const limitsUpdate = buildLimitsUpdate(limits, listing);
  const options = properties.map((property) => ({
    value: property.id,
    label: property.id === listing.suggestedPropertyId ? `${property.name} (${t("priceLabs.suggested")})` : property.name,
  }));

  return (
    <Glass className="mb-4">
      <div className="font-semibold">{listing.name || listing.id}</div>
      <p className="text-xs text-[var(--text-muted)]">{t("priceLabs.listingMeta", { pms: pmsLabel(listing.pms), currency })}</p>
      <p className="text-xs text-[var(--text-muted)]">
        {t("priceLabs.limitsLine", { base: money(listing.base), min: money(listing.min), max: money(listing.max) })}
      </p>
      {!listing.pushEnabled ? <p className="mt-1 text-xs text-[var(--accent)]">{t("priceLabs.syncOff")}</p> : null}

      {!link ? (
        properties.length ? (
          <div className="mt-4 space-y-3">
            <FormDropdown
              label={t("priceLabs.chooseProperty")}
              value={propertyId}
              options={options}
              placeholder={t("priceLabs.chooseProperty")}
              onChange={setPropertyId}
            />
            <Button className="w-full" loading={linkMutation.isPending} disabled={!propertyId} onClick={() => linkMutation.mutate()}>
              {t("priceLabs.link")}
            </Button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--text-secondary)]">{t("priceLabs.noProperties")}</p>
        )
      ) : (
        <div className="mt-4 space-y-4">
          <div>
            <div className="text-sm font-semibold">{t("priceLabs.linkedTo", { name: link.propertyName })}</div>
            {link.lastPulledAt ? (
              <p className="text-xs text-[var(--text-muted)]">{t("priceLabs.pulledAt", { date: formatDate(link.lastPulledAt) })}</p>
            ) : null}
            {link.lastError ? <p className="mt-1 text-xs text-[var(--accent)]">{link.lastError}</p> : null}
          </div>

          <div>
            <FormSelect
              label={t("priceLabs.modeLabel")}
              value={link.mode}
              options={[
                { value: "OCUPAI", label: t("priceLabs.modeOcupai") },
                { value: "DIRECT", label: t("priceLabs.modeDirect") },
              ]}
              onChange={(mode) => {
                if (mode !== link.mode) update.mutate({ mode: mode as PriceLabsMode });
              }}
            />
            <p className="text-xs text-[var(--text-muted)]">
              {link.mode === "OCUPAI" ? t("priceLabs.modeOcupaiHint") : t("priceLabs.modeDirectHint")}
            </p>
          </div>

          {link.mode === "OCUPAI" ? (
            <div>
              <FormSelect
                label={t("priceLabs.approvalLabel")}
                value={link.requireApproval ? "on" : "off"}
                options={[
                  { value: "on", label: t("priceLabs.approvalOn") },
                  { value: "off", label: t("priceLabs.approvalOff") },
                ]}
                onChange={(next) => {
                  const requireApproval = next === "on";
                  if (requireApproval !== link.requireApproval) update.mutate({ requireApproval });
                }}
              />
              <p className="text-xs text-[var(--text-muted)]">{t("priceLabs.approvalHint")}</p>
            </div>
          ) : null}

          <div>
            <div className="text-sm font-semibold">{t("priceLabs.limitsTitle")}</div>
            <p className="mb-2 text-xs text-[var(--text-muted)]">{t("priceLabs.limitsHint")}</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t("priceLabs.min")} value={limits.min} onChange={(min) => setLimits((prev) => ({ ...prev, min }))} />
              <Field label={t("priceLabs.base")} value={limits.base} onChange={(base) => setLimits((prev) => ({ ...prev, base }))} />
              <Field label={t("priceLabs.max")} value={limits.max} onChange={(max) => setLimits((prev) => ({ ...prev, max }))} />
            </div>
            {"invalid" in limitsUpdate ? <p className="text-xs text-[var(--accent)]">{t("priceLabs.limitsInvalid")}</p> : null}
            <div className="mt-3">
              <Button
                className="w-full"
                loading={saveLimits.isPending}
                disabled={!("body" in limitsUpdate)}
                onClick={() => {
                  if ("body" in limitsUpdate) saveLimits.mutate(limitsUpdate.body);
                }}
              >
                {t("priceLabs.saveLimits")}
              </Button>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)]">{t("priceLabs.handPricedNote")}</p>
          <div className="text-center">
            <Button
              variant="danger-ghost"
              size="sm"
              loading={unlink.isPending}
              onClick={() => {
                if (confirm(`${t("priceLabs.unlinkTitle")}\n\n${t("priceLabs.unlinkBody")}`)) unlink.mutate();
              }}
            >
              {t("priceLabs.unlink")}
            </Button>
          </div>
        </div>
      )}
    </Glass>
  );
}

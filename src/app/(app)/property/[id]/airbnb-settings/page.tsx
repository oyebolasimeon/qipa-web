"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { SkeletonDetail } from "@/components/skeleton";
import { Button, ErrorBanner, Field, FormSelect, Glass, PageHeader } from "@/components/ui";
import {
  buildExtraRows,
  buildSettingsUpdate,
  draftFromSettings,
  LEAD_TIME_HOURS,
  MAX_NOTICE_DAYS,
  TURNOVER_DAYS,
  WEEKDAY_KEYS,
  type AirbnbSettingsDraft,
  type AirbnbSettingsResponse,
} from "@/lib/airbnb-settings";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { canManageAutomations } from "@/lib/roles";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Glass className="mb-4">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      <div className="space-y-4">{children}</div>
    </Glass>
  );
}

function YesNo({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <FormSelect
        label={label}
        value={value ? "yes" : "no"}
        options={[
          { value: "yes", label: "On" },
          { value: "no", label: "Off" },
        ]}
        onChange={(next) => onChange(next === "yes")}
      />
      {hint ? <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p> : null}
    </div>
  );
}

function Weekdays({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean[];
  onChange: (value: boolean[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={`field-wrap ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      <div className="field-label">{label}</div>
      <div className="choice-chips">
        {WEEKDAY_KEYS.map((key, index) => (
          <button
            key={key}
            type="button"
            className={`choice-chip ${value[index] ? "on" : ""}`}
            onClick={() => onChange(value.map((on, i) => (i === index ? !on : on)))}
          >
            {t(`airbnbSettings.weekday.${key}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

const digits = (value: string) => value.replace(/[^0-9]/g, "");

export default function AirbnbSettingsPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = canManageAutomations(session?.membership.role);
  const queryKey = ["airbnb-settings", id];
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const query = useQuery({
    queryKey,
    queryFn: () => apiRequest<AirbnbSettingsResponse>(`/api/properties/${id}/airbnb-settings`, { token: session?.token }),
    enabled: !!session?.token && !!id,
    refetchOnMount: "always",
  });

  const base = useMemo(() => (query.data ? draftFromSettings(query.data) : null), [query.data]);
  const [draft, setDraft] = useState<AirbnbSettingsDraft | null>(null);
  useEffect(() => {
    if (base) setDraft(base);
  }, [base]);

  const hasData = Boolean(
    query.data &&
      (Object.keys(query.data.availability).length ||
        Object.keys(query.data.pricing).length ||
        Object.keys(query.data.booking).length),
  );

  const applyResult = (data: AirbnbSettingsResponse) => {
    queryClient.setQueryData(queryKey, data);
    void queryClient.invalidateQueries({ queryKey: ["property", id] });
  };

  const save = useMutation({
    mutationFn: (payload: unknown) =>
      apiRequest<AirbnbSettingsResponse>(`/api/properties/${id}/airbnb-settings`, {
        method: "PUT",
        token: session?.token,
        body: payload,
      }),
    onSuccess: (data) => {
      setError("");
      setNotice(t("airbnbSettings.savedBody"));
      applyResult(data);
    },
    onError: (err: Error) => {
      setNotice("");
      setError(err.message || t("airbnbSettings.saveFailed"));
    },
  });

  const refresh = useMutation({
    mutationFn: () =>
      apiRequest<AirbnbSettingsResponse>(`/api/properties/${id}/airbnb-settings?refresh=1`, { token: session?.token }),
    onSuccess: (data) => {
      setError("");
      setNotice("");
      applyResult(data);
    },
    onError: (err: Error) => setError(err.message || t("airbnbSettings.refreshFailed")),
  });

  const set = <K extends keyof AirbnbSettingsDraft>(key: K, value: AirbnbSettingsDraft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const result = base && draft ? buildSettingsUpdate(base, draft) : null;

  const onSave = () => {
    if (!result) return;
    setNotice("");
    if (result.invalid.length) {
      setError(`${t("airbnbSettings.checkValues")}: ${result.invalid.map((key) => t(`airbnbSettings.field.${key}`)).join(", ")}`);
      return;
    }
    setError("");
    save.mutate(result.payload);
  };

  const onRefresh = () => {
    if (window.confirm(`${t("airbnbSettings.refreshTitle")}\n\n${t("airbnbSettings.refreshBody")}`)) {
      refresh.mutate();
    }
  };

  if (query.isPending || (query.data && hasData && !draft)) {
    return (
      <div className="mx-auto max-w-3xl">
        <SkeletonDetail />
      </div>
    );
  }

  if (!query.data?.linked || !hasData || !draft) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("airbnbSettings.title")} />
        <ErrorBanner message={error} />
        <Glass>
          <p className="text-sm text-[var(--text-secondary)]">
            {query.data?.linked ? t("airbnbSettings.noneYet") : t("airbnbSettings.notLinked")}
          </p>
          {query.data?.linked && canEdit ? (
            <Button className="mt-4" loading={refresh.isPending} onClick={() => refresh.mutate()}>
              {t("airbnbSettings.loadFromAirbnb")}
            </Button>
          ) : null}
        </Glass>
      </div>
    );
  }

  const dis = !canEdit;
  const extraRows = buildExtraRows(query.data.extras);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t("airbnbSettings.title")}
        subtitle={t("airbnbSettings.intro")}
        action={
          canEdit ? (
            <Button variant="ghost" size="sm" loading={refresh.isPending} onClick={onRefresh}>
              {t("airbnbSettings.refreshCta")}
            </Button>
          ) : undefined
        }
      />
      {query.data.syncedAt ? (
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          {t("airbnbSettings.lastRead", { date: new Date(query.data.syncedAt).toLocaleString() })}
        </p>
      ) : null}
      <ErrorBanner message={error} />
      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-muted)] px-3 py-2 text-sm text-[var(--primary)]">
          {notice}
        </div>
      ) : null}

      <Section title={t("airbnbSettings.sectionNotice")}>
        <div className={dis ? "pointer-events-none opacity-60" : undefined}>
          <FormSelect
            label={t("airbnbSettings.advanceNotice")}
            value={draft.leadTime == null ? "" : String(draft.leadTime)}
            options={LEAD_TIME_HOURS.map((hours) => ({
              value: String(hours),
              label:
                hours === 0
                  ? t("airbnbSettings.atCheckIn")
                  : hours >= 48
                    ? t("airbnbSettings.days", { count: hours / 24 })
                    : t("airbnbSettings.hours", { count: hours }),
            }))}
            onChange={(value) => set("leadTime", Number(value))}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">{t("airbnbSettings.advanceNoticeHint")}</p>
        </div>
        <YesNo
          label={t("airbnbSettings.requestBelowNotice")}
          hint={t("airbnbSettings.requestBelowNoticeHint")}
          value={draft.allowRtbLead}
          onChange={(value) => set("allowRtbLead", value)}
          disabled={dis}
        />
        <div className={dis ? "pointer-events-none opacity-60" : undefined}>
          <FormSelect
            label={t("airbnbSettings.bookingWindow")}
            value={draft.maxDaysNotice == null ? "" : String(draft.maxDaysNotice)}
            options={MAX_NOTICE_DAYS.map((days) => ({
              value: String(days),
              label: days === -1 ? t("airbnbSettings.noLimit") : t("airbnbSettings.months", { count: Math.round(days / 30) }),
            }))}
            onChange={(value) => set("maxDaysNotice", Number(value))}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">{t("airbnbSettings.bookingWindowHint")}</p>
        </div>
        <YesNo
          label={t("airbnbSettings.requestBeyondWindow")}
          value={draft.allowRtbMaxDays}
          onChange={(value) => set("allowRtbMaxDays", value)}
          disabled={dis}
        />
        <div className={dis ? "pointer-events-none opacity-60" : undefined}>
          <FormSelect
            label={t("airbnbSettings.turnover")}
            value={draft.turnover == null ? "" : String(draft.turnover)}
            options={TURNOVER_DAYS.map((days) => ({
              value: String(days),
              label: t("airbnbSettings.turnoverDays", { count: days }),
            }))}
            onChange={(value) => set("turnover", Number(value))}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">{t("airbnbSettings.turnoverHint")}</p>
        </div>
      </Section>

      <Section title={t("airbnbSettings.sectionStay")}>
        <Field label={t("airbnbSettings.minNights")} value={draft.minNights} onChange={(v) => set("minNights", digits(v))} />
        <Field label={t("airbnbSettings.maxNights")} value={draft.maxNights} onChange={(v) => set("maxNights", digits(v))} />
        <YesNo
          label={t("airbnbSettings.requestAboveMax")}
          value={draft.allowRtbMaxNights}
          onChange={(value) => set("allowRtbMaxNights", value)}
          disabled={dis}
        />
        <Weekdays label={t("airbnbSettings.checkInDays")} value={draft.checkInDays} onChange={(v) => set("checkInDays", v)} disabled={dis} />
        <Weekdays label={t("airbnbSettings.checkOutDays")} value={draft.checkOutDays} onChange={(v) => set("checkOutDays", v)} disabled={dis} />
      </Section>

      <Section title={t("airbnbSettings.sectionPricing")}>
        <Field label={t("airbnbSettings.price")} value={draft.price} onChange={(v) => set("price", v)} />
        <Field label={t("airbnbSettings.weekendPrice")} value={draft.weekendPrice} onChange={(v) => set("weekendPrice", v)} />
        <Field label={t("airbnbSettings.cleaningFee")} value={draft.cleaningFee} onChange={(v) => set("cleaningFee", v)} />
        <Field label={t("airbnbSettings.guestsIncluded")} value={draft.guestsIncluded} onChange={(v) => set("guestsIncluded", digits(v))} />
        <Field label={t("airbnbSettings.extraPerson")} value={draft.extraPerson} onChange={(v) => set("extraPerson", v)} />
      </Section>

      <Section title={t("airbnbSettings.sectionBooking")}>
        <div className={dis ? "pointer-events-none opacity-60" : undefined}>
          <FormSelect
            label={t("airbnbSettings.instantBook")}
            value={draft.instantBook}
            options={[
              { value: "everyone", label: t("airbnbSettings.instantEveryone") },
              { value: "well_reviewed_guests", label: t("airbnbSettings.instantReviewed") },
            ]}
            onChange={(value) => set("instantBook", value)}
          />
        </div>
        <Field
          label={t("airbnbSettings.checkInFrom")}
          placeholder={t("airbnbSettings.flexible")}
          value={draft.checkInStart}
          onChange={(v) => set("checkInStart", digits(v))}
        />
        <Field
          label={t("airbnbSettings.checkInUntil")}
          placeholder={t("airbnbSettings.flexible")}
          value={draft.checkInEnd}
          onChange={(v) => set("checkInEnd", digits(v))}
        />
        <Field label={t("airbnbSettings.checkOutBy")} value={draft.checkOut} onChange={(v) => set("checkOut", digits(v))} />
      </Section>

      <Section title={t("airbnbSettings.sectionHouseRules")}>
        <YesNo label={t("airbnbSettings.children")} value={draft.allowsChildren} onChange={(v) => set("allowsChildren", v)} disabled={dis} />
        <YesNo label={t("airbnbSettings.infants")} value={draft.allowsInfants} onChange={(v) => set("allowsInfants", v)} disabled={dis} />
        <YesNo label={t("airbnbSettings.pets")} value={draft.allowsPets} onChange={(v) => set("allowsPets", v)} disabled={dis} />
        {draft.allowsPets ? (
          <Field label={t("airbnbSettings.petCapacity")} value={draft.petCapacity} onChange={(v) => set("petCapacity", digits(v))} />
        ) : null}
        <YesNo label={t("airbnbSettings.smoking")} value={draft.allowsSmoking} onChange={(v) => set("allowsSmoking", v)} disabled={dis} />
        <YesNo label={t("airbnbSettings.events")} value={draft.allowsEvents} onChange={(v) => set("allowsEvents", v)} disabled={dis} />
      </Section>

      {extraRows.length ? (
        <Section title={t("airbnbSettings.extrasTitle")}>
          <p className="text-xs text-[var(--text-muted)]">{t("airbnbSettings.extrasNote")}</p>
          {extraRows.map((row) => (
            <div key={row.key}>
              <div className="field-label">{t(`airbnbSettings.extra.${row.key}`)}</div>
              <p className="whitespace-pre-line text-sm text-[var(--text-secondary)]">{row.value}</p>
            </div>
          ))}
        </Section>
      ) : null}

      {canEdit ? (
        <div className="pb-10">
          <p className="mb-3 text-xs text-[var(--text-muted)]">{t("airbnbSettings.saveHint")}</p>
          <Button className="w-full" loading={save.isPending} disabled={!result?.changed} onClick={onSave}>
            {t("airbnbSettings.save")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

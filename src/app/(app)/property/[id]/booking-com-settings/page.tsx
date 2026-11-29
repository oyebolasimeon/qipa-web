"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SkeletonDetail } from "@/components/skeleton";
import { Button, ErrorBanner, Field, FormSelect, Glass, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { canManageAutomations } from "@/lib/roles";

type BookingComMapping = {
  roomTypeCode: string;
  rateCode: string;
  occupancy: number | null;
  pricingType: string | null;
  primary: boolean;
  readOnly: boolean;
};

type BookingComSettings =
  | { linked: false }
  | {
      linked: true;
      title: string | null;
      isActive: boolean;
      hotelId: string;
      currency: string;
      pricingType: string | null;
      machineAccount: string | null;
      sendEmailNotifications: boolean;
      email: string;
      mappings: BookingComMapping[];
    };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Glass className="mb-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint ? <p className="mb-3 mt-1 text-xs text-[var(--text-muted)]">{hint}</p> : <div className="mb-3" />}
      <div className="space-y-3">{children}</div>
    </Glass>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="meta-line">
      <span>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export default function BookingComSettingsPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = canManageAutomations(session?.membership.role);
  const queryKey = ["booking-com-settings", id];
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const query = useQuery({
    queryKey,
    queryFn: () => apiRequest<BookingComSettings>(`/api/properties/${id}/booking-com-settings`, { token: session?.token }),
    enabled: !!session?.token && !!id,
    refetchOnMount: "always",
  });

  const saved = query.data?.linked ? query.data : null;
  const [notify, setNotify] = useState(false);
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (saved) {
      setNotify(saved.sendEmailNotifications);
      setEmail(saved.email);
    }
  }, [saved?.sendEmailNotifications, saved?.email]);

  const changed = saved ? notify !== saved.sendEmailNotifications || email.trim() !== saved.email : false;
  const emailInvalid = notify && !EMAIL_RE.test(email.trim());

  const save = useMutation({
    mutationFn: () =>
      apiRequest<BookingComSettings>(`/api/properties/${id}/booking-com-settings`, {
        method: "PUT",
        token: session?.token,
        body: { sendEmailNotifications: notify, email: email.trim() },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setError("");
      setNotice(t("bookingComSettings.savedBody"));
    },
    onError: (err: Error) => {
      setNotice("");
      setError(err.message || t("bookingComSettings.saveFailed"));
    },
  });

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-3xl">
        <SkeletonDetail />
      </div>
    );
  }

  if (!query.data?.linked) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("bookingComSettings.title")} />
        <Glass>
          <p className="text-sm text-[var(--text-secondary)]">{t("bookingComSettings.notLinked")}</p>
        </Glass>
      </div>
    );
  }

  const info = query.data;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("bookingComSettings.title")} subtitle={t("bookingComSettings.intro")} />
      <ErrorBanner message={error} />
      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-muted)] px-3 py-2 text-sm text-[var(--primary)]">
          {notice}
        </div>
      ) : null}

      <Section title={t("bookingComSettings.title")}>
        <Row label={t("bookingComSettings.status")} value={info.isActive ? t("bookingComSettings.active") : t("bookingComSettings.paused")} />
        <Row label={t("bookingComSettings.hotelId")} value={info.hotelId} />
        <Row label={t("bookingComSettings.currency")} value={info.currency || "—"} />
        <Row
          label={t("bookingComSettings.pricingModel")}
          value={info.pricingType === "OBP" ? t("bookingComSettings.occupancyBased") : t("bookingComSettings.perRoom")}
        />
      </Section>

      <Section title={t("bookingComSettings.sectionMappings")} hint={t("bookingComSettings.mappingsHint")}>
        {info.mappings.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("bookingComSettings.noMappings")}</p>
        ) : (
          info.mappings.map((m, index) => (
            <div key={`${m.roomTypeCode}-${m.rateCode}-${index}`} className="border-t border-[var(--border)] pt-3">
              <div className="font-semibold">
                {t("bookingComSettings.mappingRoomRate", { room: m.roomTypeCode, rate: m.rateCode })}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {[
                  m.occupancy != null ? t("bookingComSettings.occupancy", { count: m.occupancy }) : null,
                  m.primary ? t("bookingComSettings.primary") : t("bookingComSettings.pricesOnly"),
                  m.readOnly ? t("bookingComSettings.readOnlyRate") : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          ))
        )}
      </Section>

      <Section title={t("bookingComSettings.sectionNotifications")} hint={t("bookingComSettings.notificationsHint")}>
        <div className={canEdit ? undefined : "pointer-events-none opacity-60"}>
          <FormSelect
            label={t("bookingComSettings.sendNotifications")}
            value={notify ? "yes" : "no"}
            options={[
              { value: "yes", label: "On" },
              { value: "no", label: "Off" },
            ]}
            onChange={(next) => setNotify(next === "yes")}
          />
        </div>
        {notify ? (
          <Field
            label={t("bookingComSettings.notificationEmail")}
            value={email}
            placeholder={t("bookingComSettings.emailPlaceholder")}
            autoComplete="email"
            onChange={setEmail}
          />
        ) : null}
        {emailInvalid ? <p className="text-xs text-[var(--accent)]">{t("bookingComSettings.emailInvalid")}</p> : null}
      </Section>

      <Section title={t("bookingComSettings.sectionContent")}>
        <p className="text-sm text-[var(--text-secondary)]">{t("bookingComSettings.contentNote")}</p>
      </Section>

      {canEdit ? (
        <div className="pb-10">
          <Button
            className="w-full"
            loading={save.isPending}
            disabled={!changed || emailInvalid}
            onClick={() => {
              setNotice("");
              setError("");
              save.mutate();
            }}
          >
            {t("bookingComSettings.save")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

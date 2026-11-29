"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button, ErrorBanner, Field, PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import {
  connectBookingCom,
  connectVrbo,
  disconnectBookingComProperty,
  ensurePlatformSyncChannel,
  getBookingComProperties,
  startAirbnbConnect,
} from "@/lib/channel-sync";
import { useTranslation } from "@/lib/i18n";
import { OTA_PLATFORM_META, type OtaPlatform } from "@/lib/ota-platforms";

const NEW_PROPERTY = "__new_property__";

function rememberConnected(orgId: string | undefined, platform: OtaPlatform) {
  if (!orgId) return;
  const key = `qipa_connected_platforms_${orgId}`;
  try {
    const current = JSON.parse(localStorage.getItem(key) ?? "[]") as OtaPlatform[];
    localStorage.setItem(key, JSON.stringify([...new Set([...(Array.isArray(current) ? current : []), platform])]));
  } catch {
    localStorage.setItem(key, JSON.stringify([platform]));
  }
}

function MappingInner() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const platform = (params.get("platform") ?? "AIRBNB") as OtaPlatform;
  const meta = OTA_PLATFORM_META[platform] ?? OTA_PLATFORM_META.AIRBNB;
  const orgId = session?.organization.id;

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [hotelId, setHotelId] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [propertyName, setPropertyName] = useState("");
  // The property this hotel belongs to: an existing property id, NEW_PROPERTY, or null until chosen.
  const [targetProperty, setTargetProperty] = useState<string | null>(null);

  const bookingQuery = useQuery({
    queryKey: ["booking-com-properties", orgId],
    queryFn: () => getBookingComProperties(session!.token),
    enabled: !!session?.token && !!orgId && platform === "BOOKING_COM",
  });
  const bookingConnected = bookingQuery.data?.connected ?? [];
  const bookingAvailable = bookingQuery.data?.available ?? [];

  // Airbnb keeps its hosted authorisation; Booking.com and Vrbo connect from the form below.
  useEffect(() => {
    if (platform !== "AIRBNB" || !session?.token) return;
    let cancelled = false;
    (async () => {
      try {
        await ensurePlatformSyncChannel(session.token);
        const { url } = await startAirbnbConnect(session.token);
        if (!cancelled) window.location.href = url;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t("platformMapping.openFailed"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [platform, session?.token, t]);

  async function submit() {
    if (!session?.token || submitting) return;
    setError("");
    setNotice("");
    if (platform === "BOOKING_COM" && !hotelId.trim()) {
      setError(t("platformMapping.missingFields"));
      return;
    }
    if (platform === "BOOKING_COM" && bookingAvailable.length > 0 && targetProperty === null) {
      setError(t("platformMapping.missingFields"));
      return;
    }
    if (platform === "VRBO" && (!username.trim() || !password)) {
      setError(t("platformMapping.missingFields"));
      return;
    }
    setSubmitting(true);
    try {
      await ensurePlatformSyncChannel(session.token);
      if (platform === "BOOKING_COM") {
        const linkTo = targetProperty && targetProperty !== NEW_PROPERTY ? targetProperty : undefined;
        const result = await connectBookingCom(session.token, {
          name: linkTo ? undefined : propertyName.trim() || undefined,
          hotelId: hotelId.trim(),
          propertyId: linkTo,
        });
        setHotelId("");
        setPropertyName("");
        setTargetProperty(null);
        setNotice(result.linkedToExisting ? t("platformMapping.linkedBody") : t("platformMapping.connectedBookingBody"));
        await queryClient.invalidateQueries({ queryKey: ["booking-com-properties", orgId] });
        await queryClient.invalidateQueries({ queryKey: ["properties"] });
      } else {
        const result = await connectVrbo(session.token, { username: username.trim(), password });
        setPassword("");
        setDoneMessage(t("platformMapping.connectedVrboBody", { count: result.mapped }));
      }
      rememberConnected(orgId, platform);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("platformMapping.openFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function removeProperty(id: string, name: string) {
    if (!session?.token) return;
    if (!window.confirm(`${t("platformMapping.removeTitle", { name })}\n\n${t("platformMapping.removeBody")}`)) return;
    setRemoving(id);
    setError("");
    try {
      await disconnectBookingComProperty(session.token, id);
      setNotice(t("platformMapping.removed", { name }));
      await queryClient.invalidateQueries({ queryKey: ["booking-com-properties", orgId] });
      await queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("platformMapping.openFailed"));
    } finally {
      setRemoving(null);
    }
  }

  const subtitle =
    platform === "AIRBNB"
      ? t("platformMapping.airbnbSubtitle")
      : platform === "BOOKING_COM"
        ? t("platformMapping.bookingSubtitle")
        : t("platformMapping.vrboSubtitle");

  function renderBookingCom() {
    const hasConnected = bookingConnected.length > 0;
    return (
      <div className="space-y-4">
        {hasConnected ? (
          <div className="space-y-2">
            <p className="font-semibold">{t("platformMapping.connectedProperties")}</p>
            {bookingConnected.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3">
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="text-sm text-[var(--text-muted)]">{t("platformMapping.hotelIdLabel", { id: item.hotelId ?? "" })}</p>
                </div>
                <Button
                  variant="danger-ghost"
                  size="sm"
                  loading={removing === item.id}
                  disabled={removing !== null}
                  onClick={() => void removeProperty(item.id, item.name)}
                >
                  {t("channels.disconnect")}
                </Button>
              </div>
            ))}
          </div>
        ) : null}

        {notice ? <p className="font-medium text-[var(--primary)]">{notice}</p> : null}

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <p className="font-semibold">
            {hasConnected ? t("platformMapping.addAnother") : t("platformMapping.connectHeading")}
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--text-muted)]">
            <li>{t("platformMapping.bookingStep1")}</li>
            <li>{t("platformMapping.bookingStep2")}</li>
          </ol>
          {bookingAvailable.length > 0 ? (
            <div className="space-y-2">
              <p className="font-semibold">{t("platformMapping.choosePropertyLabel")}</p>
              <p className="text-sm text-[var(--text-muted)]">{t("platformMapping.choosePropertyHint")}</p>
              <div className="flex flex-wrap gap-2">
                {bookingAvailable.map((property) => (
                  <button
                    key={property.id}
                    type="button"
                    onClick={() => setTargetProperty(property.id)}
                    className={`rounded-full border px-3 py-1.5 text-sm ${
                      targetProperty === property.id
                        ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                        : "border-[var(--border)]"
                    }`}
                  >
                    {property.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTargetProperty(NEW_PROPERTY)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    targetProperty === NEW_PROPERTY
                      ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                      : "border-[var(--border)]"
                  }`}
                >
                  {t("platformMapping.createNewPropertyOption")}
                </button>
              </div>
            </div>
          ) : null}

          {bookingAvailable.length === 0 || targetProperty === NEW_PROPERTY ? (
            <>
              <p className="text-sm text-[var(--text-muted)]">{t("platformMapping.newPropertyHint")}</p>
              <Field
                label={t("platformMapping.propertyNameLabel")}
                value={propertyName}
                onChange={setPropertyName}
                placeholder={t("platformMapping.propertyNamePlaceholder")}
              />
            </>
          ) : null}
          <Field
            label={t("platformMapping.hotelId")}
            value={hotelId}
            onChange={setHotelId}
            placeholder={t("platformMapping.hotelIdPlaceholder")}
          />
          <ErrorBanner message={error} />
          <Button type="submit" loading={submitting}>
            {hasConnected ? t("platformMapping.addProperty") : t("platformMapping.connect", { platform: meta.label })}
          </Button>
        </form>

        {hasConnected ? (
          <Link href="/channels" className="btn btn-primary btn-md inline-flex">
            {t("platformMapping.done")}
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="max-w-xl">
      <PageHeader title={t("platformMapping.title", { platform: meta.label })} subtitle={subtitle} />
      {platform !== "BOOKING_COM" ? <ErrorBanner message={error} /> : null}

      {platform === "AIRBNB" ? (
        <p className="text-[var(--text-muted)]">{error ? "" : t("platformMapping.connecting")}</p>
      ) : platform === "BOOKING_COM" ? (
        renderBookingCom()
      ) : doneMessage ? (
        <div className="space-y-4">
          <p className="font-semibold">{t("platformMapping.connectedTitle", { platform: meta.label })}</p>
          <p className="text-[var(--text-muted)]">{doneMessage}</p>
          <Link href="/channels" className="btn btn-primary btn-md inline-flex">
            {t("platformMapping.done")}
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field
            label={t("platformMapping.vrboUsername")}
            value={username}
            onChange={setUsername}
            autoComplete="username"
          />
          <Field
            label={t("platformMapping.vrboPassword")}
            value={password}
            onChange={setPassword}
            type="password"
            autoComplete="current-password"
          />
          <p className="text-sm text-[var(--text-muted)]">{t("platformMapping.vrboPrivacy")}</p>
          <ErrorBanner message={error} />
          <Button type="submit" loading={submitting}>
            {t("platformMapping.connect", { platform: meta.label })}
          </Button>
        </form>
      )}
    </div>
  );
}

export default function PlatformMappingPage() {
  return (
    <Suspense fallback={<p className="text-[var(--text-muted)]">Loading…</p>}>
      <MappingInner />
    </Suspense>
  );
}

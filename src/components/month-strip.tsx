"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { bookingSourceColor, STOP_SELL_COLOR } from "@/lib/booking-source";
import { useTranslation } from "@/lib/i18n";
import { ocupaiPropertyName } from "@/lib/property-name";
import type { CalendarView } from "@/lib/types";

type PropertyRow = CalendarView["properties"][number];

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateKey(value: string) {
  return value.slice(0, 10);
}

function nightMeta(property: PropertyRow, key: string) {
  const stay = property.reservations.find((reservation) => {
    const start = dateKey(reservation.checkIn);
    const end = dateKey(reservation.checkOut);
    return start <= key && end > key && reservation.status !== "CANCELLED";
  });
  if (stay) return { stay, filled: true as const, color: bookingSourceColor(stay.source) };
  const day = property.days.find((item) => dateKey(item.date) === key);
  const blocked = Boolean(day?.stopSell || ["BLOCKED", "MAINTENANCE", "OWNER_STAY"].includes(day?.status ?? ""));
  if (blocked) return { stay: undefined, filled: true as const, color: STOP_SELL_COLOR };
  return { stay: undefined, filled: false as const, color: undefined };
}

export function MonthStripCalendar({
  properties,
  year,
  month,
  onMonthChange,
}: {
  properties: PropertyRow[];
  year: number;
  month: number;
  onMonthChange: (year: number, month: number) => void;
}) {
  const { t } = useTranslation();
  const days = new Date(year, month + 1, 0).getDate();
  const keys = Array.from({ length: days }, (_, index) => iso(year, month, index + 1));
  const title = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }).toUpperCase();

  const go = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    onMonthChange(next.getFullYear(), next.getMonth());
  };

  return (
    <div className="strip-list">
      <div className="strip-month">
        <button type="button" onClick={() => go(-1)} className="text-[var(--mist)]" aria-label="Previous month">
          <ChevronLeft size={18} />
        </button>
        <div className="strip-pill">
          <span className="strip-dot" />
          {title}
        </div>
        <button type="button" onClick={() => go(1)} className="text-[var(--mist)]" aria-label="Next month">
          <ChevronRight size={18} />
        </button>
      </div>
      {properties.map((property) => {
        const nights = keys.map((key) => nightMeta(property, key));
        const free = nights.filter((night) => !night.filled).length;
        const pct = keys.length ? Math.round(((keys.length - free) / keys.length) * 100) : 0;
        return (
          <article key={property.id} className="strip-card">
            <div className="strip-card-head">
              <Link href={`/property-calendar/${property.id}`} className="strip-card-copy">
                <span className="strip-card-name">{ocupaiPropertyName(property)}</span>
                <span className="strip-card-occupancy">{t("calendar.occupancyPct", { pct })}</span>
              </Link>
              <span className="strip-free">{t("calendar.freeNights", { count: free })}</span>
            </div>
            <div className="strip-nights">
              {keys.map((key, index) => {
                const night = nights[index];
                return night?.stay ? (
                  <Link
                    key={key}
                    href={`/reservation/${night.stay.id}`}
                    className="strip-night"
                    style={{ background: night.color }}
                    title={night.stay.guestName}
                  />
                ) : (
                  <span key={key} className="strip-night" style={night?.color ? { background: night.color } : undefined} />
                );
              })}
            </div>
          </article>
        );
      })}
    </div>
  );
}

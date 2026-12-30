"use client";

import Link from "next/link";
import { Home } from "lucide-react";
import { useEffect, useRef } from "react";
import { bookingSourceColor } from "@/lib/booking-source";
import { useTranslation } from "@/lib/i18n";
import { mediaUrl } from "@/lib/api";
import { ocupaiPropertyName } from "@/lib/property-name";
import type { CalendarView } from "@/lib/types";

const DAY = 56;
const LEFT = 120;
const ROW = 84;
const GUTTER = 5;

type PropertyRow = CalendarView["properties"][number];

function dateKey(value: string) {
  return value.slice(0, 10);
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function clipSpan(days: string[], checkIn: string, checkOut: string) {
  if (!days.length) return null;
  const startKey = dateKey(checkIn);
  const endKey = dateKey(checkOut);
  const first = days[0];
  const last = days[days.length - 1];
  // Include the checkout day so same-day turnover (checkout + check-in) is visible.
  if (endKey < first || startKey > last) return null;
  const start = startKey <= first ? 0 : days.indexOf(startKey);
  let end: number;
  if (endKey > last) {
    end = days.length;
  } else {
    const checkoutIndex = days.indexOf(endKey);
    if (checkoutIndex < 0) return null;
    end = checkoutIndex + 1;
  }
  if (start < 0 || end <= start) return null;
  return { start, end };
}

function houseStatus(row: PropertyRow, today: string) {
  const checkoutToday = row.reservations.some((stay) => dateKey(stay.checkOut) === today);
  const checkInToday = row.reservations.some((stay) => dateKey(stay.checkIn) === today);
  const occupying = row.reservations.some((stay) => dateKey(stay.checkIn) <= today && dateKey(stay.checkOut) > today);
  if (checkoutToday && !occupying) return { label: "Dirty", color: "var(--warning)" };
  if (checkInToday) return { label: "Arriving", color: "var(--primary)" };
  if (occupying) return { label: "Occupied", color: "var(--success)" };
  return { label: "Vacant", color: "var(--text-muted)" };
}

function nightStopped(cell?: { status?: string; stopSell?: boolean }) {
  if (!cell) return false;
  if (cell.stopSell) return true;
  return cell.status === "BLOCKED" || cell.status === "MAINTENANCE" || cell.status === "OWNER_STAY";
}

export function OccupancyGrid({
  properties,
  onDayPress,
  focusYear,
  focusMonth,
  jumpNonce = 0,
  onVisibleMonthChange,
}: {
  properties: PropertyRow[];
  onDayPress?: (propertyId: string, date: string, nightlyRate: number, stopSell: boolean) => void;
  focusYear?: number;
  focusMonth?: number;
  jumpNonce?: number;
  onVisibleMonthChange?: (year: number, month: number) => void;
}) {
  const days = properties[0]?.days.map((day) => dateKey(day.date)) ?? [];
  const today = todayKey();
  const todayIndex = days.indexOf(today);
  const width = Math.max(days.length * DAY, DAY);
  const scrollRef = useRef<HTMLDivElement>(null);
  const skipMonthReport = useRef(false);
  const visibleMonth = useRef("");
  const dayStamp = `${days[0] ?? ""}:${days[days.length - 1] ?? ""}:${days.length}`;

  const scrollToIndex = (index: number) => {
    const node = scrollRef.current;
    if (!node || index < 0) return;
    skipMonthReport.current = true;
    node.scrollLeft = Math.max(0, index * DAY);
    window.requestAnimationFrame(() => {
      skipMonthReport.current = false;
    });
  };

  const scrollToMonth = (year: number, month: number) => {
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
    const index = days.findIndex((day) => day.startsWith(prefix));
    if (index < 0) return;
    visibleMonth.current = `${year}-${month}`;
    scrollToIndex(index);
  };

  useEffect(() => {
    if (!days.length) return;
    if (todayIndex >= 0) {
      visibleMonth.current = `${today.slice(0, 4)}-${Number(today.slice(5, 7)) - 1}`;
      scrollToIndex(Math.max(0, todayIndex - 2));
      return;
    }
    if (focusYear != null && focusMonth != null) scrollToMonth(focusYear, focusMonth);
    // Jump when the loaded day range changes. Month chips use jumpNonce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayStamp]);

  useEffect(() => {
    if (!jumpNonce || focusYear == null || focusMonth == null || !days.length) return;
    scrollToMonth(focusYear, focusMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpNonce]);

  const reportVisibleMonth = () => {
    if (skipMonthReport.current || !onVisibleMonthChange || !days.length) return;
    const node = scrollRef.current;
    if (!node) return;
    const index = Math.min(days.length - 1, Math.max(0, Math.round(node.scrollLeft / DAY)));
    const key = days[index];
    if (!key) return;
    const nextYear = Number(key.slice(0, 4));
    const nextMonth = Number(key.slice(5, 7)) - 1;
    const stamp = `${nextYear}-${nextMonth}`;
    if (stamp === visibleMonth.current) return;
    visibleMonth.current = stamp;
    onVisibleMonthChange(nextYear, nextMonth);
  };

  return (
    <div className="occ">
      <div className="occ-scroll" ref={scrollRef} onScroll={reportVisibleMonth}>
        <div className="occ-grid" style={{ minWidth: LEFT + width }}>
          <div className="occ-corner" />
          <div className="occ-days" style={{ width }}>
            {days.map((day, index) => {
              const date = new Date(`${day}T12:00:00`);
              return (
                <div key={day} className={`occ-dayhead ${index === todayIndex ? "today" : ""}`}>
                  <span>{date.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                  <span>{date.getDate()}</span>
                </div>
              );
            })}
          </div>
          <div className="occ-labels">
            {properties.map((property) => {
              const status = houseStatus(property, today);
              return (
                <Link key={property.id} href={`/property-calendar/${property.id}`} className="occ-label">
                  {property.coverPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(property.coverPhotoUrl)} alt="" className="occ-thumb" />
                  ) : (
                    <span className="occ-thumb flex items-center justify-center text-[var(--primary)]">
                      <Home size={15} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <div className="occ-name">{ocupaiPropertyName(property)}</div>
                    <div className="occ-status" style={{ color: status.color }}>
                      {status.label}
                    </div>
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="occ-lanes" style={{ width }}>
            {todayIndex >= 0 ? (
              <div className="occ-now" style={{ left: todayIndex * DAY + DAY / 2, height: properties.length * ROW }} />
            ) : null}
            {properties.map((property) => (
              <Lane key={property.id} property={property} days={days} todayIndex={todayIndex} onDayPress={onDayPress} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Lane({
  property,
  days,
  todayIndex,
  onDayPress,
}: {
  property: PropertyRow;
  days: string[];
  todayIndex: number;
  onDayPress?: (propertyId: string, date: string, nightlyRate: number, stopSell: boolean) => void;
}) {
  const { t } = useTranslation();
  const booked = property.reservations
    .map((reservation) => {
      const span = clipSpan(days, reservation.checkIn, reservation.checkOut);
      return span ? { reservation, ...span } : null;
    })
    .filter(Boolean) as Array<{ reservation: PropertyRow["reservations"][number]; start: number; end: number }>;
  const occupied = new Set<number>();
  for (const block of booked) {
    for (let i = block.start; i < block.end; i += 1) occupied.add(i);
  }
  const blockedSpans: Array<{ start: number; end: number }> = [];
  let open = -1;
  for (let i = 0; i <= days.length; i += 1) {
    const closed = i < days.length && !occupied.has(i) && nightStopped(property.days[i]);
    if (closed && open < 0) open = i;
    if (!closed && open >= 0) {
      blockedSpans.push({ start: open, end: i });
      open = -1;
    }
  }

  return (
    <div
      className="occ-lane"
      style={{ width: days.length * DAY }}
      onClick={(event) => {
        const index = Math.floor(event.nativeEvent.offsetX / DAY);
        if (index < 0 || index >= days.length) return;
        const cell = property.days[index];
        onDayPress?.(property.id, days[index], cell?.nightlyRate ?? property.basePrice, nightStopped(cell));
      }}
    >
      {days.map((day, index) => {
        const cell = property.days[index];
        const blocked = nightStopped(cell);
        return (
          <div key={day} className="occ-cell" style={{ left: index * DAY, width: DAY }}>
            {index === todayIndex ? <span className="occ-todaycol" /> : null}
            {!occupied.has(index) && !blocked && cell ? (
              <span className="occ-rate">£{Math.round(cell.nightlyRate)}</span>
            ) : null}
          </div>
        );
      })}
      {blockedSpans.map(({ start, end }) => (
        <span
          key={`blocked-${start}`}
          className="occ-blocked"
          style={{ left: start * DAY + GUTTER, width: Math.max((end - start) * DAY - GUTTER * 2, 24) }}
        >
          {t("calendar.stopSell")}
        </span>
      ))}
      {booked.map(({ reservation, start, end }) => {
        const lastDay = end - 1;
        const sharesCheckout = booked.some(
          (other) => other.reservation.id !== reservation.id && other.start === lastDay,
        );
        const sharesCheckin = booked.some(
          (other) => other.reservation.id !== reservation.id && other.end - 1 === start,
        );
        let left = start * DAY + GUTTER;
        let width = Math.max((end - start) * DAY - GUTTER * 2, 48);
        if (sharesCheckin) {
          left += DAY / 2;
          width = Math.max(width - DAY / 2, 24);
        }
        if (sharesCheckout) {
          width = Math.max(width - DAY / 2, 24);
        }
        return (
          <Link
            key={reservation.id}
            href={`/reservation/${reservation.id}`}
            className="occ-bar"
            style={{
              left,
              width,
              background: bookingSourceColor(reservation.source),
            }}
          >
            {reservation.guestName}
          </Link>
        );
      })}
    </div>
  );
}

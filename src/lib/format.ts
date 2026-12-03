const formatLocale = "en-GB";

export function formatCurrency(value: number, currency = "GBP") {
  return new Intl.NumberFormat(formatLocale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/** 24-hour HH:MM. 15:00 stays 15:00; a bare hour such as 15 becomes 15:00. */
export function formatClockTime(time = "15:00") {
  const [rawHours, rawMinutes] = String(time).split(":");
  const hours = Number(rawHours);
  const minutes = Number(rawMinutes);
  const h = Number.isFinite(hours) ? Math.min(23, Math.max(0, Math.trunc(hours))) : 15;
  const m = Number.isFinite(minutes) ? Math.min(59, Math.max(0, Math.trunc(minutes))) : 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Stay dates are calendar days at UTC midnight — format in UTC so they never shift a day. */
function asCalendarDate(dateStr: string) {
  const key = String(dateStr).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return new Date(`${key}T12:00:00.000Z`);
  }
  return new Date(dateStr);
}

function isCalendarDayValue(dateStr: string) {
  const raw = String(dateStr);
  const key = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return raw.length === 10 || /T00:00:00(\.000)?Z$/i.test(raw);
}

export function formatDate(dateStr: string) {
  if (isCalendarDayValue(dateStr)) {
    return asCalendarDate(dateStr).toLocaleDateString(formatLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return new Date(dateStr).toLocaleDateString(formatLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatWhen(dateStr: string) {
  const date = new Date(dateStr);
  return date.toLocaleString(formatLocale, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function occupancyPct(value: number) {
  return `${Math.round((Number.isFinite(value) ? value : 0) * 100)}%`;
}

export function docId(item?: { id?: string; _id?: string } | string | null) {
  if (!item) return "";
  if (typeof item === "string") return item;
  return item.id ?? item._id ?? "";
}

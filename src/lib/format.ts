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

export function formatDate(dateStr: string) {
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

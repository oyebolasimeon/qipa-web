/** Single inbox stay badge — mutually exclusive lifecycle states. */
export type InboxStayPhase =
  | "upcoming"
  | "in_house"
  | "checked_out"
  | "cancelled"
  | "pending";

const PENDING_STATUSES = new Set(["PENDING", "INQUIRY", "PENDING_APPROVAL", "EXPIRED"]);
const CANCELLED_STATUSES = new Set(["CANCELLED", "NO_SHOW"]);

function dayKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

/**
 * One label for the inbox row: Upcoming / In-house / Checked out / Cancelled / Pending.
 * Uses reservation status first, then check-in / check-out dates.
 */
export function inboxStayPhase(
  stay: { checkIn?: string; checkOut?: string; status?: string } | null | undefined,
  now = new Date(),
): InboxStayPhase | null {
  if (!stay) return null;
  const status = String(stay.status ?? "");
  if (CANCELLED_STATUSES.has(status)) return "cancelled";
  if (PENDING_STATUSES.has(status)) return "pending";

  if (status === "CHECKED_OUT") return "checked_out";
  if (status === "CHECKED_IN") return "in_house";

  if (!stay.checkIn || !stay.checkOut) {
    if (status === "CONFIRMED") return "upcoming";
    return null;
  }

  const inKey = stay.checkIn.slice(0, 10);
  const outKey = stay.checkOut.slice(0, 10);
  const todayKey = dayKey(now);
  if (todayKey >= outKey) return "checked_out";
  if (todayKey >= inKey) return "in_house";
  return "upcoming";
}

/** Host-facing urgency for an inbox stay: in-house, or days until check-in. */
export type StayUrgency = { kind: "in_house" } | { kind: "days"; days: number };

function dayKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function stayUrgency(
  stay: { checkIn?: string; checkOut?: string; status?: string } | null | undefined,
  now = new Date(),
): StayUrgency | null {
  if (!stay?.checkIn || !stay?.checkOut) return null;
  const status = String(stay.status ?? "");
  if (status === "CANCELLED" || status === "NO_SHOW" || status === "EXPIRED" || status === "CHECKED_OUT") {
    return null;
  }
  const inKey = stay.checkIn.slice(0, 10);
  const outKey = stay.checkOut.slice(0, 10);
  const todayKey = dayKey(now);
  if (todayKey >= outKey) return null;
  if (todayKey >= inKey) return { kind: "in_house" };
  const days = Math.round(
    (Date.parse(`${inKey}T12:00:00`) - Date.parse(`${todayKey}T12:00:00`)) / 86_400_000,
  );
  return { kind: "days", days: Math.max(1, days) };
}

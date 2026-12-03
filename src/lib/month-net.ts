export type NetRevenueStay = {
  checkIn: string;
  status?: string;
  totalAmount?: number;
  netAmount?: number | null;
};

/** Amount shown on the calendar for a stay: banked net when known, otherwise the guest total. */
export function calendarStayAmount(stay: {
  netAmount?: number | null;
  totalAmount?: number | null;
}): number | null {
  if (stay.netAmount != null && Number.isFinite(stay.netAmount)) return stay.netAmount;
  if (typeof stay.totalAmount === "number" && Number.isFinite(stay.totalAmount) && stay.totalAmount > 0) {
    return stay.totalAmount;
  }
  return null;
}

/**
 * Net revenue for one month, counting each stay in the month it checks in (matches the Airbnb "By check in" view).
 * Pending requests are not counted yet. When the channel did not report a fee, the guest total is used so
 * Booking.com (and similar) stays still appear on the calendar total.
 */
export function monthNetRevenue(stays: NetRevenueStay[], year: number, month: number) {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  let net = 0;
  let counted = 0;
  let notReported = 0;
  let usedGuestTotal = 0;
  for (const stay of stays) {
    if (!stay.checkIn.startsWith(prefix)) continue;
    if (stay.status === "PENDING" || stay.status === "CANCELLED") continue;
    if (stay.netAmount != null && Number.isFinite(stay.netAmount)) {
      net += stay.netAmount;
      counted += 1;
      continue;
    }
    if (typeof stay.totalAmount === "number" && stay.totalAmount > 0) {
      net += stay.totalAmount;
      counted += 1;
      usedGuestTotal += 1;
      continue;
    }
    notReported += 1;
  }
  return { net: Math.round(net * 100) / 100, counted, notReported, usedGuestTotal };
}

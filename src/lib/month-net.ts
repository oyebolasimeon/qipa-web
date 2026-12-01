export type NetRevenueStay = {
  checkIn: string;
  status?: string;
  netAmount?: number | null;
};

/**
 * Net revenue for one month, counting each stay in the month it checks in (matches the Airbnb "By check in" view).
 * Pending requests are not counted yet. Stays whose channel did not report a fee are counted separately, not as the full total.
 */
export function monthNetRevenue(stays: NetRevenueStay[], year: number, month: number) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  let net = 0;
  let counted = 0;
  let notReported = 0;
  for (const stay of stays) {
    if (!stay.checkIn.startsWith(prefix)) continue;
    if (stay.status === 'PENDING' || stay.status === 'CANCELLED') continue;
    if (stay.netAmount == null) {
      notReported += 1;
      continue;
    }
    net += stay.netAmount;
    counted += 1;
  }
  return { net: Math.round(net * 100) / 100, counted, notReported };
}

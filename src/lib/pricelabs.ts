export type PriceLabsMode = 'OCUPAI' | 'DIRECT';

export type PriceLabsLink = {
  propertyId: string;
  propertyName: string;
  mode: PriceLabsMode;
  requireApproval: boolean;
  lastPulledAt: string | null;
  lastError: string | null;
  pendingCount: number;
};

export type PriceLabsListing = {
  id: string;
  pms: string;
  name: string;
  currency: string | null;
  base: number | null;
  min: number | null;
  max: number | null;
  pushEnabled: boolean;
  lastPushedAt: string | null;
  defaultMode: PriceLabsMode;
  suggestedPropertyId: string | null;
  link: PriceLabsLink | null;
};

export type PriceLabsChannelProperty = {
  id: string;
  name: string;
  priceLabsSends: boolean;
};

export type PriceLabsStatus = {
  /** Channex key limited to this organisation, for pasting into PriceLabs. */
  channexKey: string | null;
  channelProperties: PriceLabsChannelProperty[];
} & (
  | { connected: false }
  | {
      connected: true;
      status: 'ACTIVE' | 'ERROR';
      lastSyncAt: string | null;
      lastError: string | null;
      listings: PriceLabsListing[];
      properties: Array<{ id: string; name: string }>;
    }
);

export type PriceLabsSyncResult = {
  propertyId: string;
  propertyName: string;
  status: 'applied' | 'proposed' | 'unchanged' | 'skipped' | 'error';
  changedNights: number;
  message?: string;
};

export type PriceProposalGroup = {
  propertyId: string;
  propertyName: string;
  currency: string | null;
  pendingCount: number;
  firstDate: string;
  lastDate: string;
  averageChangePercent: number | null;
  items: Array<{
    id: string;
    date: string;
    currentRate: number | null;
    proposedRate: number;
    currentMinStay: number | null;
    proposedMinStay: number | null;
  }>;
};

export type LimitsDraft = { base: string; min: string; max: string };

export function limitsDraftFrom(listing: Pick<PriceLabsListing, 'base' | 'min' | 'max'>): LimitsDraft {
  const text = (value: number | null) => (value == null ? '' : String(value));
  return { base: text(listing.base), min: text(listing.min), max: text(listing.max) };
}

function parsePrice(value: string): number | null | 'invalid' {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1_000_000 ? parsed : 'invalid';
}

/**
 * Turns the typed limits into the request body, sending only what changed.
 * Returns `invalid` when a price is not a number or the order min <= base <= max is broken.
 */
export function buildLimitsUpdate(
  draft: LimitsDraft,
  listing: Pick<PriceLabsListing, 'base' | 'min' | 'max'>,
): { body: { base?: number; min?: number; max?: number } } | { invalid: true } | { unchanged: true } {
  const parsed = {
    base: parsePrice(draft.base),
    min: parsePrice(draft.min),
    max: parsePrice(draft.max),
  };
  if (parsed.base === 'invalid' || parsed.min === 'invalid' || parsed.max === 'invalid') return { invalid: true };
  const { base, min, max } = parsed;
  if (min != null && base != null && min > base) return { invalid: true };
  if (base != null && max != null && base > max) return { invalid: true };
  if (min != null && max != null && min > max) return { invalid: true };

  const body: { base?: number; min?: number; max?: number } = {};
  if (base != null && base !== listing.base) body.base = base;
  if (min != null && min !== listing.min) body.min = min;
  if (max != null && max !== listing.max) body.max = max;
  return Object.keys(body).length ? { body } : { unchanged: true };
}

export function countSyncResults(results: PriceLabsSyncResult[]) {
  return {
    proposed: results.filter((r) => r.status === 'proposed').length,
    applied: results.filter((r) => r.status === 'applied').length,
    skipped: results.filter((r) => r.status === 'skipped' || r.status === 'error').length,
  };
}

/** The name PriceLabs gives the system a listing is connected through, as shown to people. */
export function pmsLabel(pms: string): string {
  const value = pms.trim();
  if (!value) return '';
  // Our channel connection is never shown under its supplier's name.
  if (value.toLowerCase().includes('channex')) return 'Connected channels';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

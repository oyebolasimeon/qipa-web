type Rec = Record<string, unknown>;

export type AirbnbExtras = {
  info: Record<
    | 'name' | 'summary' | 'space' | 'access' | 'interaction' | 'neighborhood' | 'transit' | 'notes'
    | 'houseRules' | 'houseManual' | 'directions' | 'checkInMethod' | 'permitId' | 'wifiNetwork' | 'wifiPassword',
    string
  >;
  cancellation: string;
  deposit: number | null;
  fees: Array<{ type: string; amount: number | null; amountType: string }>;
  taxes: Array<{ type: string; amount: number | null; amountType: string }>;
  discounts: Array<{ type: string; change: number | null; threshold: number | null }>;
  expectations: string[];
  seasonalMinNights: Array<{ start: string; end: string; minNights: number | null }>;
};

export type AirbnbSettingsResponse = {
  linked: boolean;
  syncedAt: string | null;
  availability: Rec;
  pricing: Rec;
  booking: Rec;
  extras?: AirbnbExtras;
};

export type ExtraKey =
  | 'name' | 'summary' | 'space' | 'access' | 'interaction' | 'neighborhood' | 'transit' | 'notes'
  | 'houseRules' | 'houseManual' | 'directions' | 'checkInMethod' | 'permitId' | 'wifiNetwork' | 'wifiPassword'
  | 'cancellation' | 'deposit' | 'fees' | 'taxes' | 'discounts' | 'expectations' | 'seasonalMinNights';

function humanise(code: string): string {
  const words = code.replace(/^PASS_THROUGH_/, '').replace(/_/g, ' ').toLowerCase().trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/** Read-only rows for what Airbnb holds that Ocupai shows but cannot send back. Empty values are left out. */
export function buildExtraRows(extras?: AirbnbExtras): Array<{ key: ExtraKey; value: string }> {
  if (!extras) return [];
  const rows: Array<{ key: ExtraKey; value: string }> = [];
  const add = (key: ExtraKey, value: string) => {
    if (value.trim()) rows.push({ key, value: value.trim() });
  };
  const infoOrder: ExtraKey[] = [
    'name', 'summary', 'space', 'access', 'interaction', 'neighborhood', 'transit', 'notes', 'houseRules',
    'houseManual', 'directions', 'checkInMethod', 'wifiNetwork', 'wifiPassword', 'permitId',
  ];
  for (const key of infoOrder) add(key, extras.info[key as keyof AirbnbExtras['info']] ?? '');
  add('cancellation', humanise(extras.cancellation));
  add('deposit', extras.deposit ? String(extras.deposit) : '');
  const money = (item: { type: string; amount: number | null; amountType: string }) =>
    `${humanise(item.type)}: ${item.amount ?? '—'}${item.amountType ? ` (${humanise(item.amountType).toLowerCase()})` : ''}`;
  add('fees', extras.fees.map(money).join('\n'));
  add('taxes', extras.taxes.map(money).join('\n'));
  add(
    'discounts',
    extras.discounts
      .map((rule) => `${humanise(rule.type)}${rule.threshold != null ? ` ${rule.threshold}` : ''}: ${rule.change ?? '—'}%`)
      .join('\n'),
  );
  add('expectations', extras.expectations.map(humanise).join('\n'));
  add(
    'seasonalMinNights',
    extras.seasonalMinNights.map((rule) => `${rule.start} → ${rule.end}: ${rule.minNights ?? '—'}`).join('\n'),
  );
  return rows;
}

export type AirbnbSettingsDraft = {
  leadTime: number | null;
  allowRtbLead: boolean;
  maxDaysNotice: number | null;
  allowRtbMaxDays: boolean;
  minNights: string;
  maxNights: string;
  allowRtbMaxNights: boolean;
  turnover: number | null;
  checkInDays: boolean[];
  checkOutDays: boolean[];
  price: string;
  weekendPrice: string;
  guestsIncluded: string;
  extraPerson: string;
  cleaningFee: string;
  instantBook: string;
  checkInStart: string;
  checkInEnd: string;
  checkOut: string;
  allowsChildren: boolean;
  allowsInfants: boolean;
  allowsPets: boolean;
  petCapacity: string;
  allowsSmoking: boolean;
  allowsEvents: boolean;
};

/** Hours of notice Airbnb accepts; 48, 72 and 168 are 2, 3 and 7 days. */
export const LEAD_TIME_HOURS = [0, 2, 6, 12, 24, 48, 72, 168] as const;
/** Days ahead guests can book; -1 means no limit. */
export const MAX_NOTICE_DAYS = [-1, 30, 60, 90, 180, 365] as const;
export const TURNOVER_DAYS = [0, 1, 2] as const;
/** Airbnb lists weekday flags Sunday first. */
export const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function rec(value: unknown): Rec {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {};
}

function numOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function text(value: unknown): string {
  const n = numOrNull(value);
  return n == null ? '' : String(n);
}

function flags(value: unknown): boolean[] {
  return Array.isArray(value) && value.length === 7 ? value.map(Boolean) : Array(7).fill(true);
}

/** A clock hour as plain digits, or '' when Airbnb holds "flexible". */
function hourText(value: unknown): string {
  return /^\d{1,2}$/.test(String(value ?? '')) ? String(Number(value)) : '';
}

export function draftFromSettings(settings: Pick<AirbnbSettingsResponse, 'availability' | 'pricing' | 'booking'>): AirbnbSettingsDraft {
  const a = settings.availability;
  const p = settings.pricing;
  const b = settings.booking;
  const g = rec(b.guest_controls);
  return {
    leadTime: numOrNull(a.booking_lead_time),
    allowRtbLead: a.allow_rtb_below_booking_lead_time === true,
    maxDaysNotice: numOrNull(a.max_days_notice),
    allowRtbMaxDays: a.allow_rtb_beyond_max_days_notice === true,
    minNights: text(a.default_min_nights),
    maxNights: text(a.default_max_nights),
    allowRtbMaxNights: a.allow_rtb_above_max_nights === true,
    turnover: numOrNull(a.turnover_days),
    checkInDays: flags(a.day_of_week_check_in),
    checkOutDays: flags(a.day_of_week_check_out),
    price: text(p.default_daily_price),
    weekendPrice: text(p.weekend_price),
    guestsIncluded: text(p.guests_included),
    extraPerson: text(p.price_per_extra_person),
    cleaningFee: text(p.cleaning_fee),
    instantBook: String(b.instant_booking_allowed_category ?? ''),
    checkInStart: hourText(b.check_in_time_start),
    checkInEnd: hourText(b.check_in_time_end),
    checkOut: hourText(b.check_out_time),
    allowsChildren: g.allows_children_as_host === true,
    allowsInfants: g.allows_infants_as_host === true,
    allowsPets: g.allows_pets_as_host === true,
    petCapacity: text(g.pet_capacity),
    allowsSmoking: g.allows_smoking_as_host === true,
    allowsEvents: g.allows_events_as_host === true,
  };
}

export type AirbnbSettingsUpdate = {
  availability?: Rec;
  pricing?: Rec;
  booking?: Rec;
};

type ToggleKey =
  | 'allowRtbLead'
  | 'allowRtbMaxDays'
  | 'allowRtbMaxNights'
  | 'allowsChildren'
  | 'allowsInfants'
  | 'allowsPets'
  | 'allowsSmoking'
  | 'allowsEvents';
export type InvalidField = Exclude<keyof AirbnbSettingsDraft, ToggleKey>;

export type BuildResult = { payload: AirbnbSettingsUpdate; invalid: InvalidField[]; changed: boolean };

const same = <T,>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);

/** Builds a request with only the fields that differ from what Airbnb last reported. */
export function buildSettingsUpdate(base: AirbnbSettingsDraft, draft: AirbnbSettingsDraft): BuildResult {
  const availability: Rec = {};
  const pricing: Rec = {};
  const booking: Rec = {};
  const guest: Rec = {};
  const invalid: InvalidField[] = [];

  const intField = (key: InvalidField, min: number, max: number, onValid: (n: number) => void) => {
    if (same(base[key], draft[key])) return;
    const n = numOrNull(draft[key]);
    if (n == null || !Number.isInteger(n) || n < min || n > max) invalid.push(key);
    else onValid(n);
  };
  const moneyField = (key: InvalidField, allowEmpty: boolean, onValid: (n: number | null) => void) => {
    if (same(base[key], draft[key])) return;
    const n = numOrNull(draft[key]);
    if (n == null) {
      if (allowEmpty) onValid(null);
      else invalid.push(key);
    } else if (n < 0) invalid.push(key);
    else onValid(n);
  };
  const choice = <K extends InvalidField>(key: K, onValid: (value: NonNullable<AirbnbSettingsDraft[K]>) => void) => {
    if (same(base[key], draft[key])) return;
    if (draft[key] == null || draft[key] === '') invalid.push(key);
    else onValid(draft[key] as NonNullable<AirbnbSettingsDraft[K]>);
  };

  choice('leadTime', (v) => (availability.booking_lead_time = v));
  if (base.allowRtbLead !== draft.allowRtbLead) availability.allow_rtb_below_booking_lead_time = draft.allowRtbLead;
  choice('maxDaysNotice', (v) => (availability.max_days_notice = v));
  if (base.allowRtbMaxDays !== draft.allowRtbMaxDays) availability.allow_rtb_beyond_max_days_notice = draft.allowRtbMaxDays;
  intField('minNights', 1, 1125, (n) => (availability.default_min_nights = n));
  if (!same(base.maxNights, draft.maxNights)) {
    const n = draft.maxNights.trim() === '' ? 0 : Number(draft.maxNights);
    if (!Number.isInteger(n) || n < 0 || n > 1125) invalid.push('maxNights');
    else availability.default_max_nights = n;
  }
  if (base.allowRtbMaxNights !== draft.allowRtbMaxNights) availability.allow_rtb_above_max_nights = draft.allowRtbMaxNights;
  choice('turnover', (v) => (availability.turnover_days = v));
  if (!same(base.checkInDays, draft.checkInDays)) {
    if (draft.checkInDays.some(Boolean)) availability.day_of_week_check_in = draft.checkInDays;
    else invalid.push('checkInDays');
  }
  if (!same(base.checkOutDays, draft.checkOutDays)) {
    if (draft.checkOutDays.some(Boolean)) availability.day_of_week_check_out = draft.checkOutDays;
    else invalid.push('checkOutDays');
  }

  moneyField('price', false, (n) => (pricing.default_daily_price = n));
  moneyField('weekendPrice', true, (n) => (pricing.weekend_price = n));
  intField('guestsIncluded', 1, 32, (n) => (pricing.guests_included = n));
  moneyField('extraPerson', false, (n) => (pricing.price_per_extra_person = n));
  moneyField('cleaningFee', true, (n) => (pricing.cleaning_fee = n));

  choice('instantBook', (v) => (booking.instant_booking_allowed_category = v));
  intField('checkInStart', 0, 23, (n) => (booking.check_in_time_start = String(n)));
  intField('checkInEnd', 0, 23, (n) => (booking.check_in_time_end = String(n)));
  intField('checkOut', 0, 23, (n) => (booking.check_out_time = n));
  if (base.allowsChildren !== draft.allowsChildren) guest.allows_children_as_host = draft.allowsChildren;
  if (base.allowsInfants !== draft.allowsInfants) guest.allows_infants_as_host = draft.allowsInfants;
  if (base.allowsPets !== draft.allowsPets) guest.allows_pets_as_host = draft.allowsPets;
  intField('petCapacity', 0, 5, (n) => (guest.pet_capacity = n));
  if (base.allowsSmoking !== draft.allowsSmoking) guest.allows_smoking_as_host = draft.allowsSmoking;
  if (base.allowsEvents !== draft.allowsEvents) guest.allows_events_as_host = draft.allowsEvents;
  if (Object.keys(guest).length) booking.guest_controls = guest;

  const payload: AirbnbSettingsUpdate = {};
  if (Object.keys(availability).length) payload.availability = availability;
  if (Object.keys(pricing).length) payload.pricing = pricing;
  if (Object.keys(booking).length) payload.booking = booking;
  return { payload, invalid, changed: Object.keys(payload).length > 0 };
}

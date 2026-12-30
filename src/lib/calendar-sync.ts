export type CalendarPlatform = 'AIRBNB' | 'BOOKING_COM' | 'VRBO' | 'EXPEDIA' | 'TRIP_COM' | 'OTHER';

export type CalendarDifference = {
  date: string;
  field: 'availability' | 'rate' | 'minStay' | 'stopSell';
  ocupai: number | boolean;
  channels: number | boolean | null;
  opensNight: boolean;
};

export type CalendarProblem =
  | 'NO_CHANNELS'
  | 'CHANNEL_INACTIVE'
  | 'CHANNEL_NOT_ATTACHED'
  | 'CHANNEL_NOT_MAPPED'
  | 'LAST_PUSH_FAILED';

export type CalendarSyncReport =
  | { linked: false }
  | {
      linked: true;
      status: 'IN_SYNC' | 'NEEDS_ATTENTION' | 'NO_CHANNELS';
      window: { from: string; to: string };
      channels: Array<{
        platform: CalendarPlatform;
        channelId: string;
        active: boolean;
        attached: boolean;
        mappedToCalendar: boolean | null;
      }>;
      missing: CalendarPlatform[];
      problems: CalendarProblem[];
      lastPushAt: string | null;
      lastPushError: string | null;
      checkedNights: number;
      differenceCount: number;
      opensNightCount: number;
      differences: CalendarDifference[];
    };

export type CalendarResyncResult = { pushedNights: number; bookingsChecked: number; warnings: string[] };

/** Translation key for each channel, so a channel is never shown under its supplier's name. */
export const PLATFORM_KEY = {
  AIRBNB: 'calendarSync.platformAirbnb',
  BOOKING_COM: 'calendarSync.platformBooking',
  VRBO: 'calendarSync.platformVrbo',
  EXPEDIA: 'calendarSync.platformExpedia',
  TRIP_COM: 'calendarSync.platformTripCom',
  OTHER: 'calendarSync.platformOther',
} as const;

export const FIELD_KEY = {
  availability: 'calendarSync.fieldAvailability',
  rate: 'calendarSync.fieldRate',
  minStay: 'calendarSync.fieldMinStay',
  stopSell: 'calendarSync.fieldStopSell',
} as const;

/** Days between two day keys, inclusive. */
export function nightsBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

export const BOOKING_SOURCE_COLOR = {
  DIRECT: "#2DB49B",
  AIRBNB: "#FF5960",
  BOOKING_COM: "#003680",
  VRBO: "#70B6DE",
  EXPEDIA: "#FFC72C",
  TRIP_COM: "#287DFA",
  OTHER: "#70B6DE",
} as const;

/** Darker than a free night, so a closed night is visible on the month strip. */
export const STOP_SELL_COLOR = "#A8A397";

export function bookingSourceColor(source?: string | null) {
  if (source === "DIRECT") return BOOKING_SOURCE_COLOR.DIRECT;
  if (source === "AIRBNB") return BOOKING_SOURCE_COLOR.AIRBNB;
  if (source === "BOOKING_COM") return BOOKING_SOURCE_COLOR.BOOKING_COM;
  if (source === "VRBO") return BOOKING_SOURCE_COLOR.VRBO;
  if (source === "EXPEDIA") return BOOKING_SOURCE_COLOR.EXPEDIA;
  if (source === "TRIP_COM") return BOOKING_SOURCE_COLOR.TRIP_COM;
  return BOOKING_SOURCE_COLOR.OTHER;
}

export function bookingSourceTextColor(source?: string | null) {
  return source === "EXPEDIA" ? "#1B1B1B" : "white";
}

export type OtaPlatform = "AIRBNB" | "BOOKING_COM" | "VRBO" | "EXPEDIA" | "TRIP_COM";

export const OTA_CHANNEL_CODES: Record<OtaPlatform, string> = {
  AIRBNB: "ABB",
  BOOKING_COM: "BDC",
  VRBO: "VRB",
  EXPEDIA: "Expedia",
  TRIP_COM: "CTrip",
};

export const OTA_PLATFORMS: OtaPlatform[] = ["AIRBNB", "BOOKING_COM", "VRBO", "EXPEDIA", "TRIP_COM"];

export function isHotelIdPlatform(
  platform: OtaPlatform,
): platform is "BOOKING_COM" | "EXPEDIA" | "TRIP_COM" {
  return platform === "BOOKING_COM" || platform === "EXPEDIA" || platform === "TRIP_COM";
}

export const OTA_PLATFORM_META: Record<OtaPlatform, { label: string; shortLabel: string; color: string; subtitle: string }> = {
  AIRBNB: { label: "Airbnb", shortLabel: "Airbnb", color: "#E85D6A", subtitle: "Listings & reservations" },
  BOOKING_COM: { label: "Booking.com", shortLabel: "Booking.com", color: "#003580", subtitle: "Hotels & apartments" },
  VRBO: { label: "Vrbo", shortLabel: "Vrbo", color: "#4DB4E7", subtitle: "Vacation rentals" },
  EXPEDIA: { label: "Expedia / Hotels.com", shortLabel: "Expedia", color: "#FFC72C", subtitle: "Expedia and Hotels.com bookings" },
  TRIP_COM: { label: "Trip.com", shortLabel: "Trip.com", color: "#287DFA", subtitle: "Hotels and apartments. Trip.com has no guest messaging." },
};

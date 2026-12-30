import { apiRequest } from "./api";
import { docId } from "./format";

export type ChannelConnection = {
  id?: string;
  _id?: string;
  provider: string;
  name?: string;
  status?: string;
  config?: {
    lastSyncAt?: string;
    lastSyncError?: string;
    syncing?: boolean;
    syncStartedAt?: string;
    syncFinishedAt?: string;
    connectedPlatforms?: string[];
    airbnbChannelId?: string;
  };
};

export async function ensurePlatformSyncChannel(token: string): Promise<ChannelConnection> {
  const channels = await apiRequest<ChannelConnection[]>("/api/connect", { token });
  const existing = channels.find((channel) => channel.provider === "CHANNEX");
  if (existing) return existing;
  return apiRequest<ChannelConnection>("/api/connect", {
    method: "POST",
    token,
    body: { provider: "CHANNEX", name: "Platform sync" },
  });
}

export async function syncPlatformChannel(token: string, channel: ChannelConnection) {
  return apiRequest<SyncStart>(`/api/connect/${docId(channel)}/sync`, { method: "POST", token });
}

/** What the server says when asked to sync: it answers at once and keeps working in the background. */
export type SyncStart = { started?: boolean; running?: boolean; startedAt?: string };

export function isSyncRunning(channel: ChannelConnection | undefined) {
  return Boolean(channel?.config?.syncing);
}

/**
 * Once a sync that began at `since` has finished, says how it went (an error message, or null when clean).
 * Returns undefined while it is still running or has not reported yet.
 */
export function finishedSyncOutcome(
  channel: ChannelConnection | undefined,
  since: number,
): { error: string | null } | undefined {
  const config = channel?.config;
  if (!config || config.syncing || !config.syncFinishedAt) return undefined;
  if (new Date(config.syncFinishedAt).getTime() < since) return undefined;
  return { error: config.lastSyncError ?? null };
}

export async function openPlatformMappingIframe(token: string, propertyId: string, platformCode?: string) {
  const query = platformCode
    ? `?propertyId=${propertyId}&channels=${platformCode}`
    : `?propertyId=${propertyId}`;
  return apiRequest<{ url: string }>(`/api/connect/channex/iframe${query}`, { token });
}

export function platformSyncChannel(channels: ChannelConnection[] | undefined) {
  return channels?.find((channel) => channel.provider === "CHANNEX");
}

export async function startAirbnbConnect(token: string) {
  return apiRequest<{ url: string }>("/api/connect/airbnb/connect", { method: "POST", token });
}

export async function markOtaPlatformConnected(token: string, platform: string) {
  return apiRequest(`/api/connect/platforms/${platform}/connected`, { method: "POST", token });
}

export async function disconnectOtaPlatform(token: string, platform: string) {
  return apiRequest(`/api/connect/platforms/${platform}/disconnect`, { method: "POST", token });
}

export async function importAirbnbListings(token: string) {
  return apiRequest<{ imported: number; mapped: number; skipped: number; errors: string[] }>(
    "/api/connect/airbnb/import",
    { method: "POST", token },
  );
}

export async function connectBookingCom(
  token: string,
  input: { name?: string; hotelId: string; propertyId?: string },
) {
  return apiRequest<{ connected: boolean; channelId: string; hotelId: string; propertyId: string; linkedToExisting?: boolean }>(
    "/api/connect/booking-com/connect",
    { method: "POST", token, body: input },
  );
}

export async function connectVrbo(token: string, input: { username: string; password: string }) {
  return apiRequest<{ connected: boolean; channelId: string; listings: number; mapped: number; created: number; errors: string[] }>(
    "/api/connect/vrbo/connect",
    { method: "POST", token, body: input },
  );
}

export type BookingComPropertyList = {
  connected: Array<{ id: string; name: string; hotelId: string | null; channelId: string | null }>;
  available: Array<{ id: string; name: string }>;
};

export async function getBookingComProperties(token: string) {
  return apiRequest<BookingComPropertyList>("/api/connect/booking-com/properties", { token });
}

export async function disconnectBookingComProperty(token: string, propertyId: string) {
  return apiRequest<{ propertyId: string; connected: boolean }>(
    `/api/connect/booking-com/properties/${propertyId}/disconnect`,
    { method: "POST", token },
  );
}

function hotelPlatformPath(platform: "EXPEDIA" | "TRIP_COM") {
  return platform === "EXPEDIA" ? "expedia" : "trip-com";
}

export async function connectHotelPlatform(
  token: string,
  platform: "EXPEDIA" | "TRIP_COM",
  input: { name?: string; hotelId: string; propertyId?: string },
) {
  return apiRequest<{ connected: boolean; channelId: string; hotelId: string; propertyId: string; linkedToExisting?: boolean }>(
    `/api/connect/${hotelPlatformPath(platform)}/connect`,
    { method: "POST", token, body: input },
  );
}

export async function getHotelPlatformProperties(token: string, platform: "EXPEDIA" | "TRIP_COM") {
  return apiRequest<BookingComPropertyList>(`/api/connect/${hotelPlatformPath(platform)}/properties`, { token });
}

export async function disconnectHotelPlatformProperty(
  token: string,
  platform: "EXPEDIA" | "TRIP_COM",
  propertyId: string,
) {
  return apiRequest<{ propertyId: string; connected: boolean }>(
    `/api/connect/${hotelPlatformPath(platform)}/properties/${propertyId}/disconnect`,
    { method: "POST", token },
  );
}

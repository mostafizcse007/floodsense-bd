import type {
  AlertRole,
  CommunityReport,
  DemGrid,
  FFWCStation,
  ForecastPayload,
  GeoJSONCollection,
  LocationPackage,
  PlaceSearchResult,
  ReliefAllocation,
  ReplayEventMeta,
  ReportStatus,
  Shelter,
  Snapshot64District,
  TelegramStatus,
  TelegramSubscriber,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ??
  (typeof window !== "undefined" &&
  window.location.hostname !== "localhost" &&
  window.location.hostname !== "127.0.0.1"
    ? ""
    : "http://127.0.0.1:8000");

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const getGeoJSON = () => apiFetch<GeoJSONCollection>("/api/geojson");

export const getDemGrid = () => apiFetch<DemGrid>("/api/dem-grid");

export const getFFWCStations = () => apiFetch<FFWCStation[]>("/api/ffwc/stations");

export const ingestFFWCReading = (body: {
  district: string;
  water_level_mpwd: number;
  change_24h_m: number;
}) =>
  apiFetch("/api/ffwc/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const clearFFWCReading = (district: string) =>
  apiFetch(`/api/ffwc/ingest/${encodeURIComponent(district)}`, { method: "DELETE" });

export const getBdSnapshot = (forceRefresh = false) =>
  apiFetch<{ districts: Snapshot64District[] }>(
    `/api/bd/snapshot?force_refresh=${forceRefresh}`
  );

export const searchBdPlaces = (q: string) =>
  apiFetch<{ results: PlaceSearchResult[] }>(
    `/api/bd/search?q=${encodeURIComponent(q)}&limit=10`
  );

export const getLocationPackage = (
  lat: number,
  lon: number,
  nameEn?: string,
  nameBn?: string
) => {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  if (nameEn) params.set("name_en", nameEn);
  if (nameBn) params.set("name_bn", nameBn);
  return apiFetch<LocationPackage>(`/api/bd/location?${params.toString()}`);
};

export const getLiveForecast = (forceRefresh = false) =>
  apiFetch<ForecastPayload>(`/api/forecast/live?force_refresh=${forceRefresh}`);

export const getReplayEvents = () => apiFetch<ReplayEventMeta[]>("/api/replay");

export const getReplayData = (eventId: string, date?: string) =>
  apiFetch<ForecastPayload>(
    `/api/replay/${eventId}${date ? `?date=${encodeURIComponent(date)}` : ""}`
  );

export const getShelters = (district?: string) =>
  apiFetch<Shelter[]>(
    `/api/shelters${district ? `?district=${encodeURIComponent(district)}` : ""}`
  );

export const getReports = (district?: string) =>
  apiFetch<{ statuses: Record<string, string>; reports: CommunityReport[] }>(
    `/api/reports${district ? `?district=${encodeURIComponent(district)}` : ""}`
  );

export const createReport = (body: {
  district: string;
  location_name: string;
  status: ReportStatus;
  water_depth_cm: number;
  reporter_name: string;
  note: string;
}) =>
  apiFetch<CommunityReport>("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const upvoteReport = (id: string) =>
  apiFetch<CommunityReport>(`/api/reports/${id}/upvote`, { method: "POST" });

export const allocateRelief = (body: {
  total_boats: number;
  total_food_packs: number;
  total_medical_kits: number;
  replay_event?: string | null;
  replay_date?: string | null;
}) =>
  apiFetch<{ allocations: ReliefAllocation[] }>("/api/relief/allocate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const simulateDistrict = (body: {
  district: string;
  rain_24h: number;
  rain_72h: number;
  rain_7d: number;
  upstream_rain_24h: number;
  upstream_rain_72h: number;
  forecast_rain_48h: number;
  river_level_ratio: number;
  river_trend_24h: number;
  soil_moisture: number;
}) =>
  apiFetch<{
    district: string;
    probability: number;
    level: "Low" | "Medium" | "High";
    exposed_population: number;
    exposed_cropland_ha: number;
    drivers: { driver: string; impact_pct: number }[];
    role_alerts: Record<AlertRole, { bn: string; en: string }>;
  }>("/api/forecast/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export async function fetchBanglaVoiceUrl(
  text_bn: string,
  voice: "bn-BD-NabanitaNeural" | "bn-BD-PradeepNeural" = "bn-BD-NabanitaNeural"
): Promise<string> {
  const res = await fetch(`${API_BASE}/api/alerts/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text_bn, voice }),
  });
  if (!res.ok) throw new Error("Bangla voice synthesis failed");
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export const dispatchTelegram = (body: {
  chat_id: string;
  district: string;
  role: AlertRole;
  include_voice: boolean;
}) =>
  apiFetch<{
    delivered: boolean;
    mode: string;
    reason?: string;
    chat_id: string;
    message?: string;
    voice_sent?: boolean;
  }>("/api/telegram/dispatch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const getTelegramStatus = () => apiFetch<TelegramStatus>("/api/telegram/status");

export const getTelegramSubscribers = () =>
  apiFetch<{ subscribers: TelegramSubscriber[] }>("/api/telegram/subscribers");

export const subscribeTelegram = (body: {
  chat_id: string;
  district: string;
  role?: AlertRole;
  name?: string;
}) =>
  apiFetch<TelegramSubscriber>("/api/telegram/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const unsubscribeTelegram = (chatId: string) =>
  apiFetch<{ unsubscribed: string }>(`/api/telegram/subscribe/${encodeURIComponent(chatId)}`, {
    method: "DELETE",
  });

export const broadcastTelegram = (body: {
  trigger_mode: "alerts_only" | "all";
  include_voice: boolean;
}) =>
  apiFetch<{
    total_subscribers: number;
    dispatched: number;
    skipped_normal: number;
    bot_configured: boolean;
    results: { chat_id: string; district: string; status: string; message?: string }[];
  }>("/api/telegram/broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

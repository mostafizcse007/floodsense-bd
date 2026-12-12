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
  WhatIfSimulationResult,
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
    cache: "no-store",
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const getGeoJSON = () =>
  apiFetch<GeoJSONCollection>("/api/geojson", { cache: "force-cache" });

export const getDemGrid = () =>
  apiFetch<DemGrid>("/api/dem-grid", { cache: "force-cache" });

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

export const getBdSnapshot = (forceRefresh = false, signal?: AbortSignal) =>
  apiFetch<{ districts: Snapshot64District[] }>(
    `/api/bd/snapshot?force_refresh=${forceRefresh}`,
    { signal }
  );

export const searchBdPlaces = (q: string) =>
  apiFetch<{ results: PlaceSearchResult[] }>(
    `/api/bd/search?q=${encodeURIComponent(q)}&limit=10`
  );

export const getLocationPackage = (
  lat: number,
  lon: number,
  nameEn?: string,
  nameBn?: string,
  signal?: AbortSignal
) => {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  if (nameEn) params.set("name_en", nameEn);
  if (nameBn) params.set("name_bn", nameBn);
  return apiFetch<LocationPackage>(`/api/bd/location?${params.toString()}`, { signal });
};

export const getLiveForecast = (forceRefresh = false, signal?: AbortSignal) =>
  apiFetch<ForecastPayload>(`/api/forecast/live?force_refresh=${forceRefresh}`, { signal });

export const getReplayEvents = () => apiFetch<ReplayEventMeta[]>("/api/replay");

export const getReplayData = (eventId: string, date?: string, signal?: AbortSignal) =>
  apiFetch<ForecastPayload>(
    `/api/replay/${eventId}${date ? `?date=${encodeURIComponent(date)}` : ""}`,
    { signal }
  );

export const getShelters = (district?: string) =>
  apiFetch<Shelter[]>(
    `/api/shelters${district ? `?district=${encodeURIComponent(district)}` : ""}`,
    { cache: "force-cache" }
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

export const simulateWhatIf = (
  body: {
    district: string;
    shock_mm: number;
    base_rain_24h?: number;
    base_rain_72h?: number;
    base_rain_7d?: number;
    base_upstream_24h?: number;
    base_upstream_72h?: number;
    base_forecast_48h?: number;
    base_discharge_ratio?: number;
    base_discharge_trend?: number;
    base_soil_moisture?: number;
  },
  signal?: AbortSignal
) =>
  apiFetch<WhatIfSimulationResult>("/api/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

export const getTelegramStatus = () => apiFetch<TelegramStatus>("/api/telegram/status");

export const getTelegramSubscriberCount = () =>
  apiFetch<{ subscriber_count: number }>("/api/telegram/subscribers");

export const testSelfTelegram = (body: { district: string; token?: string }) =>
  apiFetch<{
    delivered: boolean;
    mode: string;
    requires_token: boolean;
    district: string;
    message: string;
  }>("/api/telegram/test-self", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const getAdminTelegramSubscribers = (adminKey: string) =>
  apiFetch<{ subscribers: TelegramSubscriber[] }>("/api/telegram/admin/subscribers", {
    headers: { "X-Admin-Key": adminKey },
  });

export const unsubscribeAdminTelegram = (chatId: string, adminKey: string) =>
  apiFetch<{ unsubscribed: string }>(`/api/telegram/subscribers/${encodeURIComponent(chatId)}`, {
    method: "DELETE",
    headers: { "X-Admin-Key": adminKey },
  });

export const broadcastAdminTelegram = (
  body: { trigger_mode: "alerts_only" | "all" },
  adminKey: string
) =>
  apiFetch<{
    total_subscribers: number;
    dispatched: number;
    skipped_normal: number;
    bot_configured: boolean;
    results: { chat_id: string; district: string; status: string; message?: string }[];
  }>("/api/telegram/broadcast", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Key": adminKey,
    },
    body: JSON.stringify(body),
  });

export const sendDailyAdminTelegram = (adminKey: string) =>
  apiFetch<{
    total_subscribers: number;
    dispatched: number;
    skipped_normal: number;
    bot_configured: boolean;
  }>("/api/telegram/send-daily", {
    method: "POST",
    headers: { "X-Admin-Key": adminKey },
  });

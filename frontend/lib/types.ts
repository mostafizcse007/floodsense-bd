export type RiskLevel = "Low" | "Medium" | "High";
export type AlertRole = "household" | "farmer" | "ngo_responder";
export type ReportStatus =
  | "water_rising"
  | "road_blocked"
  | "embankment_risk"
  | "shelter_needed"
  | "heavy_rain"
  | "dense_fog"
  | "crop_stress"
  | "safe";

export interface Telemetry {
  rain_24h: number;
  rain_72h: number;
  rain_7d: number;
  upstream_rain_24h: number;
  upstream_rain_72h: number;
  forecast_rain_48h: number;
  discharge_m3s: number;
  danger_m3s: number;
  discharge_ratio: number;
  discharge_trend_24h: number;
  soil_moisture: number;
}

export interface DriverItem {
  driver: string;
  impact_pct: number;
}

export interface RoleAlertPair {
  bn: string;
  en: string;
}

export interface Shelter {
  id: string;
  district: string;
  name_en: string;
  name_bn: string;
  kind: "flood_shelter" | "elevated_school" | "hospital" | "relief_hub";
  lat: number;
  lon: number;
  elevation_m: number;
  capacity_people: number;
  has_medical: boolean;
  has_boat_dock: boolean;
  distance_km?: number;
}

export interface HydrographPoint {
  date: string;
  is_forecast: boolean;
  discharge_m3s: number;
  discharge_mean_m3s: number;
  discharge_max_m3s: number;
  danger_threshold_m3s: number;
  rain_mm: number;
  upstream_rain_mm: number;
}

export interface DistrictCard {
  district: string;
  name_en: string;
  name_bn: string;
  shape_name: string;
  basin: string;
  river_name: string;
  lat: number;
  lon: number;
  upstream_name: string;
  upstream_lat: number;
  upstream_lon: number;
  elevation_m: number;
  population: number;
  cropland_ha: number;
  probability: number;
  level: RiskLevel;
  exposed_population: number;
  exposed_cropland_ha: number;
  telemetry: Telemetry;
  drivers: DriverItem[];
  role_alerts: Record<AlertRole, RoleAlertPair>;
  alert_bn: string;
  alert_en: string;
  shelters: Shelter[];
  hydrograph: HydrographPoint[];
}

export interface ForecastSummary {
  total_monitored: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  total_exposed_population: number;
  total_exposed_cropland_ha: number;
  peak_upstream_district: string;
  peak_upstream_mm: number;
}

export interface ModelMetrics {
  threshold: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  pr_auc: number;
  confusion_matrix?: number[][];
  n_train: number;
  n_test: number;
  train_period: string;
  test_period: string;
  positive_rate_test?: number;
  pre_crossing_recall: number;
  persistence_pre_crossing_recall: number;
  persistence_overall_recall?: number;
  data_source: string;
}

export interface ReplayEventMeta {
  id: string;
  title: string;
  title_bn: string;
  subtitle: string;
  start_date: string;
  end_date: string;
  focus_date: string;
  focus_district: string;
}

export interface ForecastPayload {
  mode: "live" | "replay";
  generated_at?: string;
  event?: ReplayEventMeta;
  active_date?: string;
  dates?: string[];
  model_metrics: ModelMetrics;
  feature_importances?: Record<string, number>;
  summary: ForecastSummary;
  districts: DistrictCard[];
}

export interface DemPoint {
  district: string;
  lat: number;
  lon: number;
  elevation_m: number;
  vulnerability: number;
}

export interface DemGrid {
  summary: Record<string, { count: number; min_m: number; p25_m: number; median_m: number; p75_m: number }>;
  points: DemPoint[];
}

export interface FFWCStation {
  station_id: string;
  district: string;
  station_name: string;
  river: string;
  danger_level_mpwd: number;
  lat: number;
  lon: number;
  active_reading: {
    water_level_mpwd: number;
    change_24h_m: number;
    gauge_ratio: number;
    updated_at: string;
  } | null;
}

export interface GeoFeature {
  type: "Feature";
  properties: {
    shapeName: string;
    district_key: string | null;
    name_bn: string | null;
    monitored: boolean;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

export interface GeoJSONCollection {
  type: "FeatureCollection";
  features: GeoFeature[];
}

export interface CommunityReport {
  id: string;
  district: string;
  location_name: string;
  lat: number;
  lon: number;
  status: ReportStatus;
  water_depth_cm: number;
  reporter_name: string;
  note: string;
  verified: boolean;
  upvotes: number;
  created_at: string;
}

export interface ReliefAllocation {
  district: string;
  name_en: string;
  name_bn: string;
  level: RiskLevel;
  priority_share_pct: number;
  boats: number;
  food_packs: number;
  medical_kits: number;
  exposed_population: number;
}

export interface PlaceSearchResult {
  id: string;
  name: string;
  name_bn: string;
  subtitle: string;
  subtitle_bn?: string;
  basin?: string;
  basin_bn?: string;
  lat: number;
  lon: number;
  district_key: string;
  source: "district" | "geocoder";
  level?: RiskLevel;
}

export interface Snapshot64District {
  district: string;
  name_en: string;
  name_bn: string;
  shape_name: string;
  basin: string;
  river_name: string;
  lat: number;
  lon: number;
  is_primary_basin: boolean;
  probability: number;
  level: RiskLevel;
  discharge_m3s: number;
  discharge_ratio: number;
  temp_c: number;
  temp_min_c: number | null;
  temp_max_c: number | null;
  humidity: number;
  wind_kmh: number;
  precip_48h_mm: number;
  weather_kind: string;
  weather_en: string;
  weather_bn: string;
}

export interface HourlyPoint {
  time: string;
  temp_c: number;
  precip_prob: number;
  precip_mm: number;
  wind_kmh: number;
  visibility_km: number;
  weather_kind: string;
}

export interface DailyWeatherPoint {
  date: string;
  weather_kind: string;
  weather_en: string;
  weather_bn: string;
  temp_max_c: number;
  temp_min_c: number;
  precip_sum_mm: number;
  precip_prob_max: number;
  wind_max_kmh: number;
  et0_mm: number;
  uv_max: number;
}

export interface LocationPackage {
  location: {
    name_en: string;
    name_bn: string;
    lat: number;
    lon: number;
    nearest_district: string;
    district_name_en: string;
    district_name_bn: string;
    basin: string;
    river_name: string;
    upstream_name: string;
    elevation_m: number;
  };
  current: {
    temp_c: number;
    feels_like_c: number;
    temp_min_c: number;
    temp_max_c: number;
    humidity: number;
    dew_point_c: number;
    visibility_km: number;
    wind_kmh: number;
    wind_gusts_kmh: number;
    precipitation_mm: number;
    weather_kind: string;
    weather_en: string;
    weather_bn: string;
    us_aqi: number | null;
    pm2_5: number | null;
    et0_mm: number;
    uv_max: number;
    soil_moisture: number;
  };
  flood: {
    probability: number;
    level: RiskLevel;
    discharge_m3s: number;
    danger_m3s: number;
    discharge_ratio: number;
    rain_24h: number;
    upstream_rain_24h: number;
    forecast_rain_48h: number;
    hydrology_mode?: "river_gauge" | "drainage_index";
    calibration_badge_en?: string;
    calibration_badge_bn?: string;
  };
  advisories: {
    farming_status?: { level: RiskLevel; en: string; bn: string };
    winter: {
      level: RiskLevel;
      regime?: "monsoon" | "winter" | "heatwave" | "cool_mild";
      title_en?: string;
      title_bn?: string;
      en: string;
      bn: string;
    };
    seasonal?: {
      regime: "monsoon" | "winter" | "heatwave" | "cool_mild";
      level: RiskLevel;
      title_en: string;
      title_bn: string;
      en: string;
      bn: string;
    };
    spray: {
      status: string;
      reason_en?: string;
      reason_bn?: string;
      en: string;
      bn: string;
    };
    action_items?: { kind: string; en: string; bn: string }[];
  };
  hourly_strip: HourlyPoint[];
  daily_forecast: DailyWeatherPoint[];
  hydrograph: HydrographPoint[];
  shelters: Shelter[];
  sources: string[];
}

export interface WhatIfSimulationResult {
  district: string;
  shock_mm: number;
  probability: number;
  level: RiskLevel;
  discharge_ratio: number;
  upstream_rain_24h: number;
  forecast_rain_48h: number;
  advisory_en: string;
  advisory_bn: string;
  drivers: DriverItem[];
}

export interface TelegramStatus {
  configured: boolean;
  username: string | null;
  first_name: string;
  subscriber_count: number;
}

export interface TelegramSubscriber {
  chat_id: string;
  district: string;
  role: string;
  name?: string;
}

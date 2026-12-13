"use client";

import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Database, History, MapPinOff, Moon, PhoneCall, RefreshCw, ShieldCheck, Sun, WifiOff, X } from "lucide-react";
const BenchmarkModal = dynamic(() => import("@/components/BenchmarkModal"), { ssr: false });

const BangladeshMap = dynamic(() => import("@/components/BangladeshMap"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl surface-card overflow-hidden p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="h-5 w-40 rounded-md skeleton-shimmer" />
        <div className="h-7 w-28 rounded-lg skeleton-shimmer" />
      </div>
      <div className="h-[360px] w-full rounded-xl skeleton-shimmer" />
    </div>
  ),
});
const CrowdsourcedFeed = dynamic(() => import("@/components/CrowdsourcedFeed"), {
  ssr: false,
  loading: () => <div className="rounded-2xl surface-card h-[220px] skeleton-shimmer" />,
});
import DashboardSkeleton from "@/components/DashboardSkeleton";
const FarmerConditionsAndActions = dynamic(() => import("@/components/FarmerConditionsAndActions"), {
  ssr: false,
  loading: () => <div className="rounded-2xl surface-card h-[260px] skeleton-shimmer" />,
});
import FarmerHeroCard from "@/components/FarmerHeroCard";
const ForecastStripCard = dynamic(() => import("@/components/ForecastStripCard"), {
  ssr: false,
  loading: () => <div className="rounded-2xl surface-card h-[180px] skeleton-shimmer" />,
});
const HydrographChart = dynamic(() => import("@/components/HydrographChart"), {
  ssr: false,
  loading: () => <div className="rounded-2xl surface-card h-[240px] skeleton-shimmer" />,
});
import { LivePulseBeacon, MotionCard, SPRING_SNAPPY } from "@/components/MotionPrimitives";
import PlaceSearchBar from "@/components/PlaceSearchBar";
import { usePrefs } from "@/components/PreferencesProvider";
const TelegramAlertCard = dynamic(() => import("@/components/TelegramAlertCard"), {
  ssr: false,
  loading: () => <div className="rounded-2xl surface-card h-[160px] skeleton-shimmer" />,
});
import {
  getBdSnapshot,
  getDemGrid,
  getGeoJSON,
  getLiveForecast,
  getLocationPackage,
  getReplayData,
  getReports,
  getShelters,
  simulateWhatIf,
} from "@/lib/api";
import { evaluateFieldCalibration } from "@/lib/forecastInsights";
import type {
  CommunityReport,
  DemGrid,
  DistrictCard,
  ForecastPayload,
  GeoJSONCollection,
  LocationPackage,
  Shelter,
  Snapshot64District,
  WhatIfSimulationResult,
} from "@/lib/types";

const OFFLINE_CACHE_KEY = "floodsense_offline_cache_v1";

interface OfflineSnapshotBundle {
  savedAt: number;
  selectedDistrict: string;
  locationPkg: LocationPackage | null;
  livePayload: ForecastPayload | null;
  snapshot64: Snapshot64District[];
  shelters: Shelter[];
  reports: CommunityReport[];
  geojson: GeoJSONCollection | null;
}

function readOfflineSnapshot(): OfflineSnapshotBundle | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshotBundle;
    if (!parsed || typeof parsed !== "object" || !parsed.locationPkg) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeOfflineSnapshot(bundle: OfflineSnapshotBundle): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }
}

function computeClientWhatIfFallback(
  pkg: LocationPackage,
  districtKey: string,
  shockMm: number,
  card?: DistrictCard
): WhatIfSimulationResult {
  const baseRatio = card?.telemetry.discharge_ratio ?? pkg.flood.discharge_ratio ?? 0.35;
  const baseForecast48 = card?.telemetry.forecast_rain_48h ?? pkg.flood.forecast_rain_48h ?? 20;
  const baseUp24 = card?.telemetry.upstream_rain_24h ?? pkg.flood.upstream_rain_24h ?? 15;
  const up24 = Math.round((baseUp24 + shockMm * 0.55) * 10) / 10;
  const fc48 = Math.round((baseForecast48 + shockMm * 0.45) * 10) / 10;
  const ratio = Math.min(1.85, Math.round((baseRatio + shockMm / 310) * 1000) / 1000);
  const prob = Math.round((1 / (1 + Math.exp(-(4.5 * (ratio - 0.88) + 0.012 * fc48 - 1.2)))) * 1000) / 1000;
  const level = ratio >= 1.0 || prob >= 0.55 ? "High" : prob >= 0.25 ? "Medium" : "Low";
  const pct = Math.round(prob * 100);
  return {
    district: districtKey,
    shock_mm: shockMm,
    probability: prob,
    level,
    discharge_ratio: ratio,
    upstream_rain_24h: up24,
    forecast_rain_48h: fc48,
    advisory_en:
      level === "High"
        ? `Simulated +${shockMm} mm upstream rain pushes ${pkg.location.district_name_en} to high risk (${pct}%) — harvest ripe paddy and move livestock to high ground.`
        : level === "Medium"
        ? `Simulated +${shockMm} mm upstream rain raises ${pkg.location.district_name_en} to medium flood watch (${pct}%).`
        : `Simulated +${shockMm} mm upstream rain keeps ${pkg.location.district_name_en} at low flood risk (${pct}%).`,
    advisory_bn:
      level === "High"
        ? `সিমুলেশন (+${shockMm} মি.মি.): ${pkg.location.district_name_bn}-এ বন্যার ঝুঁকি উচ্চ (${pct}%) — পাকা ধান কেটে নিরাপদ উঁচু স্থানে নিন।`
        : level === "Medium"
        ? `সিমুলেশন (+${shockMm} মি.মি.): ${pkg.location.district_name_bn}-এ মাঝারি ঝুঁকি (${pct}%)।`
        : `সিমুলেশন (+${shockMm} মি.মি.): ${pkg.location.district_name_bn}-এ ঝুঁকি এখনো কম (${pct}%)।`,
    drivers: [],
  };
}

function replayCardToPackage(card: DistrictCard): LocationPackage {
  return {
    location: {
      name_en: card.name_en,
      name_bn: card.name_bn,
      lat: card.lat,
      lon: card.lon,
      nearest_district: card.district,
      district_name_en: card.name_en,
      district_name_bn: card.name_bn,
      basin: card.basin,
      river_name: card.river_name,
      upstream_name: card.upstream_name,
      elevation_m: card.elevation_m,
    },
    current: {
      temp_c: 27.0,
      feels_like_c: 31.0,
      temp_min_c: 24.5,
      temp_max_c: 29.0,
      humidity: 94,
      dew_point_c: 25.5,
      visibility_km: 3.5,
      wind_kmh: 22.0,
      wind_gusts_kmh: 38.0,
      precipitation_mm: card.telemetry.rain_24h,
      weather_kind: "storm",
      weather_en: "Monsoon cloudburst",
      weather_bn: "প্রবল বর্ষণ ও ঝড়ো হাওয়া",
      us_aqi: 42,
      pm2_5: 11.2,
      et0_mm: 2.1,
      uv_max: 3.0,
      soil_moisture: card.telemetry.soil_moisture,
    },
    flood: {
      probability: card.probability,
      level: card.level,
      discharge_m3s: card.telemetry.discharge_m3s,
      danger_m3s: card.telemetry.danger_m3s,
      discharge_ratio: card.telemetry.discharge_ratio,
      rain_24h: card.telemetry.rain_24h,
      upstream_rain_24h: card.telemetry.upstream_rain_24h,
      forecast_rain_48h: card.telemetry.forecast_rain_48h,
      hydrology_mode: card.telemetry.danger_m3s < 50 ? "drainage_index" : "river_gauge",
    },
    advisories: {
      farming_status: {
        level: card.level,
        en:
          card.level === "High"
            ? `High flood alert (${Math.round(card.probability * 100)}%) — harvest ripe paddy immediately and move livestock to elevated ground.`
            : "Monsoon storm replay — avoid spraying and monitor river embankment.",
        bn:
          card.level === "High"
            ? "উচ্চ বন্যার ঝুঁকি — পাকা ধান দ্রুত কেটে নিরাপদ উঁচু স্থানে ও গবাদিপশু সরিয়ে নিন।"
            : "মৌসুমি বর্ষণ রিপ্লে — স্প্রে বন্ধ রাখুন এবং নদীর পাড় নজরে রাখুন।",
      },
      seasonal: {
        regime: "monsoon",
        level: "High",
        title_en: "Monsoon, flash flood & lightning",
        title_bn: "বর্ষা, আকস্মিক বন্যা ও বজ্রপাত",
        en: "Extreme monsoon cloudburst and lightning across the basin (June 2022 historical replay). Keep field drainage clear and avoid open water.",
        bn: "অববাহিকায় অতিভারী মৌসুমি বর্ষণ ও বজ্রপাত (জুন ২০২২ ঐতিহাসিক রিপ্লে)। খেতের পানি নিষ্কাশন খোলা রাখুন এবং খোলা জলাশয় এড়িয়ে চলুন।",
      },
      winter: {
        level: "High",
        regime: "monsoon",
        title_en: "Monsoon, flash flood & lightning",
        title_bn: "বর্ষা, আকস্মিক বন্যা ও বজ্রপাত",
        en: "Extreme monsoon cloudburst and lightning across the basin (June 2022 historical replay). Keep field drainage clear and avoid open water.",
        bn: "অববাহিকায় অতিভারী মৌসুমি বর্ষণ ও বজ্রপাত (জুন ২০২২ ঐতিহাসিক রিপ্লে)। খেতের পানি নিষ্কাশন খোলা রাখুন এবং খোলা জলাশয় এড়িয়ে চলুন।",
      },
      spray: {
        status: "Avoid",
        en: "Avoid spraying today (active monsoon rain 90% probability, wind gusts 38.0 km/h >= 25 km/h limit).",
        bn: "আজ স্প্রে করবেন না (মৌসুমি বৃষ্টি ও দমকা হাওয়া ৩৮.০ কি.মি./ঘণ্টা >= ২৫ কি.মি./ঘণ্টা সীমা)।",
      },
    },
    hourly_strip: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((hr) => ({
      time: `${String(hr).padStart(2, "0")}:00`,
      temp_c: 26.5,
      precip_prob: 90,
      precip_mm: Math.round(card.telemetry.rain_24h / 12),
      wind_kmh: 22.0,
      visibility_km: 3.5,
      weather_kind: "storm",
    })),
    daily_forecast: card.hydrograph.slice(0, 7).map((h) => ({
      date: h.date,
      weather_kind: h.rain_mm > 20 ? "storm" : "rain",
      weather_en: "Heavy monsoon rain",
      weather_bn: "ভারী বৃষ্টি",
      temp_max_c: 29.0,
      temp_min_c: 24.5,
      precip_sum_mm: h.rain_mm,
      precip_prob_max: 90,
      wind_max_kmh: 28.0,
      et0_mm: 2.1,
      uv_max: 3.0,
    })),
    hydrograph: card.hydrograph,
    shelters: card.shelters,
    sources: ["2022 Historical Archive (Open-Meteo + GloFAS)"],
  };
}

type AppMode = "live" | "replay_2022";

interface DashboardViewState {
  mode: AppMode;
  selectedDistrict: string;
  liveDistrict: string;
  livePayload: ForecastPayload | null;
  replayPayload: ForecastPayload | null;
  snapshot64: Snapshot64District[];
  locationPkg: LocationPackage | null;
}

function LazySection({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mounted) return;
    const el = ref.current;
    const trigger = () => startTransition(() => setMounted(true));

    if (el && typeof IntersectionObserver !== "undefined") {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            obs.disconnect();
            trigger();
          }
        },
        { rootMargin: "300px" }
      );
      obs.observe(el);
      const onScrollOrInteract = () => {
        obs.disconnect();
        trigger();
      };
      window.addEventListener("scroll", onScrollOrInteract, { once: true, passive: true });
      window.addEventListener("pointerdown", onScrollOrInteract, { once: true, passive: true });
      const fallbackTimer = window.setTimeout(() => {
        obs.disconnect();
        window.removeEventListener("scroll", onScrollOrInteract);
        window.removeEventListener("pointerdown", onScrollOrInteract);
        trigger();
      }, 1500);
      return () => {
        obs.disconnect();
        window.removeEventListener("scroll", onScrollOrInteract);
        window.removeEventListener("pointerdown", onScrollOrInteract);
        window.clearTimeout(fallbackTimer);
      };
    }

    const tId = window.setTimeout(trigger, 250);
    return () => window.clearTimeout(tId);
  }, [mounted]);

  if (mounted) return <>{children}</>;
  return <div ref={ref}>{fallback}</div>;
}

interface DashboardClientProps {
  initialLocationPkg?: LocationPackage | null;
  initialLivePayload?: ForecastPayload | null;
  initialShelters?: Shelter[];
  initialReports?: CommunityReport[];
  initialServerTs?: number | null;
}

export default function DashboardClient({
  initialLocationPkg = null,
  initialLivePayload = null,
  initialShelters = [],
  initialReports = [],
  initialServerTs = null,
}: DashboardClientProps) {
  const { lang, setLang, theme, toggleTheme, t, fmt } = usePrefs();

  const [view, setView] = useState<DashboardViewState>({
    mode: "live",
    selectedDistrict: "dhaka",
    liveDistrict: "dhaka",
    livePayload: initialLivePayload,
    replayPayload: null,
    snapshot64: [],
    locationPkg: initialLocationPkg,
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsBanner, setGpsBanner] = useState<string | null>(null);

  const [geojson, setGeojson] = useState<GeoJSONCollection | null>(null);
  const [demGrid, setDemGrid] = useState<DemGrid | null>(null);
  const [shelters, setShelters] = useState<Shelter[]>(initialShelters);
  const [reports, setReports] = useState<CommunityReport[]>(initialReports);

  const [showBenchmark, setShowBenchmark] = useState(false);
  const [loading, setLoading] = useState(!initialLocationPkg && !initialLivePayload);
  const [isSwitchingPlace, setIsSwitchingPlace] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(initialServerTs);
  const [isOffline, setIsOffline] = useState(false);
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [shockMm, setShockMm] = useState(0);
  const [simResult, setSimResult] = useState<WhatIfSimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modeAbortRef = useRef<AbortController | null>(null);
  const placeAbortRef = useRef<AbortController | null>(null);
  const simAbortRef = useRef<AbortController | null>(null);
  const hasLocationPkgRef = useRef(Boolean(initialLocationPkg));
  const hasLivePayloadRef = useRef(Boolean(initialLivePayload));
  const hasSheltersRef = useRef(initialShelters.length > 0);
  const hasReportsRef = useRef(initialReports.length > 0);
  const gpsMessagesRef = useRef({ denied: t.gpsDenied, outside: t.gpsOutsideBd });
  gpsMessagesRef.current = { denied: t.gpsDenied, outside: t.gpsOutsideBd };

  const refreshReports = useCallback(async () => {
    const r = await getReports();
    setReports(r.reports);
  }, []);

  const loadPlace = useCallback(
    async (
      lat: number,
      lon: number,
      nameEn?: string,
      nameBn?: string,
      districtKey?: string,
      switchToLive = false
    ) => {
      placeAbortRef.current?.abort();
      const controller = new AbortController();
      placeAbortRef.current = controller;
      setShockMm(0);
      setSimResult(null);
      if (hasLocationPkgRef.current) {
        setIsSwitchingPlace(true);
      }

      if (switchToLive) {
        modeAbortRef.current?.abort();
        setView((prev) => ({
          ...prev,
          mode: "live",
          selectedDistrict: districtKey || prev.liveDistrict,
          liveDistrict: districtKey || prev.liveDistrict,
        }));
      }

      try {
        const pkg = await getLocationPackage(lat, lon, nameEn, nameBn, controller.signal);
        if (controller.signal.aborted) return;
        const resolvedKey = districtKey || pkg.location.nearest_district;
        hasLocationPkgRef.current = true;
        setView((prev) => ({
          ...prev,
          mode: switchToLive ? "live" : prev.mode,
          locationPkg: pkg,
          liveDistrict: resolvedKey,
          selectedDistrict: prev.mode === "live" || switchToLive ? resolvedKey : prev.selectedDistrict,
        }));
        setLastUpdatedAt(Date.now());
        setUsingOfflineCache(false);
        setError(null);
        setGpsBanner(null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        const cached = readOfflineSnapshot();
        const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
        if (cached && (offlineNow || !hasLocationPkgRef.current)) {
          hasLocationPkgRef.current = true;
          setIsOffline(offlineNow);
          setUsingOfflineCache(true);
          setView((prev) => ({
            ...prev,
            locationPkg: prev.locationPkg ?? cached.locationPkg,
            livePayload: prev.livePayload ?? cached.livePayload,
            snapshot64: prev.snapshot64.length > 0 ? prev.snapshot64 : cached.snapshot64,
            selectedDistrict: prev.locationPkg ? prev.selectedDistrict : cached.selectedDistrict,
          }));
          if (cached.geojson) setGeojson((g) => g ?? cached.geojson);
          if (cached.shelters.length > 0) setShelters((s) => (s.length > 0 ? s : cached.shelters));
          if (cached.reports.length > 0) setReports((r) => (r.length > 0 ? r : cached.reports));
          setLastUpdatedAt((prev) => prev ?? cached.savedAt);
        } else {
          setError(err instanceof Error ? err.message : "Failed to load location forecast");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSwitchingPlace(false);
        }
      }
    },
    []
  );

  const detectGpsLocation = useCallback(
    async (silentOnDeny = false) => {
      if (typeof window === "undefined" || !("geolocation" in navigator)) {
        if (!silentOnDeny) setGpsBanner(gpsMessagesRef.current.denied);
        return;
      }
      if (silentOnDeny && "permissions" in navigator) {
        try {
          const perm = await navigator.permissions.query({ name: "geolocation" });
          if (perm.state !== "granted") {
            return;
          }
        } catch {
          return;
        }
      }
      if (!silentOnDeny) setDetectingGps(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          const insideBd =
            latitude >= 20.5 && latitude <= 26.7 && longitude >= 88.0 && longitude <= 92.75;
          if (insideBd) {
            await loadPlace(latitude, longitude, undefined, undefined, undefined, !silentOnDeny);
          } else {
            if (!silentOnDeny) setGpsBanner(gpsMessagesRef.current.outside);
            await loadPlace(23.8103, 90.4125, "Dhaka", "ঢাকা", "dhaka", !silentOnDeny);
          }
          if (!silentOnDeny) setDetectingGps(false);
        },
        () => {
          if (!silentOnDeny) {
            setDetectingGps(false);
            setGpsBanner(gpsMessagesRef.current.denied);
          }
        },
        { timeout: 5000, maximumAge: 300000 }
      );
    },
    [loadPlace]
  );

  const loadLive = useCallback(async (force = false) => {
    modeAbortRef.current?.abort();
    const controller = new AbortController();
    modeAbortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const [live, snap] = await Promise.all([
        getLiveForecast(force, controller.signal),
        getBdSnapshot(force, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      hasLivePayloadRef.current = true;
      setView((prev) => ({
        ...prev,
        livePayload: live,
        snapshot64: snap.districts,
      }));
      const parsed = live.generated_at ? Date.parse(live.generated_at) : NaN;
      setLastUpdatedAt((prev) => prev ?? (Number.isNaN(parsed) ? Date.now() : parsed));
      setUsingOfflineCache(false);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      const cached = readOfflineSnapshot();
      const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
      if (cached && (offlineNow || !hasLivePayloadRef.current)) {
        hasLivePayloadRef.current = true;
        setIsOffline(offlineNow);
        setUsingOfflineCache(true);
        setView((prev) => ({
          ...prev,
          livePayload: prev.livePayload ?? cached.livePayload,
          snapshot64: prev.snapshot64.length > 0 ? prev.snapshot64 : cached.snapshot64,
          locationPkg: prev.locationPkg ?? cached.locationPkg,
        }));
        setLastUpdatedAt((prev) => prev ?? cached.savedAt);
      } else {
        setError(err instanceof Error ? err.message : "Failed to load live forecast");
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => {
      setIsOffline(true);
      const cached = readOfflineSnapshot();
      if (cached) {
        setUsingOfflineCache(true);
        setView((prev) => ({
          ...prev,
          locationPkg: prev.locationPkg ?? cached.locationPkg,
          livePayload: prev.livePayload ?? cached.livePayload,
          snapshot64: prev.snapshot64.length > 0 ? prev.snapshot64 : cached.snapshot64,
        }));
        setGeojson((g) => g ?? cached.geojson);
        setShelters((s) => (s.length > 0 ? s : cached.shelters));
        setReports((r) => (r.length > 0 ? r : cached.reports));
        setLastUpdatedAt((prev) => prev ?? cached.savedAt);
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (!navigator.onLine) {
      window.setTimeout(handleOffline, 0);
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!view.locationPkg || view.mode !== "live") return;
    writeOfflineSnapshot({
      savedAt: lastUpdatedAt ?? Date.now(),
      selectedDistrict: view.selectedDistrict,
      locationPkg: view.locationPkg,
      livePayload: view.livePayload,
      snapshot64: view.snapshot64,
      shelters,
      reports,
      geojson,
    });
  }, [
    view.locationPkg,
    view.livePayload,
    view.snapshot64,
    view.selectedDistrict,
    view.mode,
    lastUpdatedAt,
    shelters,
    reports,
    geojson,
  ]);

  useEffect(() => {
    // Hydrate cached static GeoJSON immediately if present so the 1.4MB map renders without re-downloading
    const cached = readOfflineSnapshot();
    if (cached?.geojson) {
      startTransition(() => {
        setGeojson((prev) => prev ?? cached.geojson);
        if (cached.shelters.length > 0) {
          setShelters((prev) => (prev.length > 0 ? prev : cached.shelters));
        }
      });
    }

    // If SSR did not pre-seed Dhaka, fetch it immediately first so Hero paints fast
    if (!hasLocationPkgRef.current) {
      loadPlace(23.8103, 90.4125, "Dhaka", "ঢাকা", "dhaka");
    }

    const secondaryTimer = window.setTimeout(() => {
      const fetches: Promise<void>[] = [];
      if (!cached?.geojson) {
        fetches.push(
          getGeoJSON().then((gj) => {
            startTransition(() => setGeojson(gj));
          })
        );
      }
      if (!hasLivePayloadRef.current) {
        fetches.push(loadLive(false));
      } else {
        // Still fetch 64-district snapshot for nationwide map coloring
        fetches.push(
          getBdSnapshot(false).then((snapRes) => {
            startTransition(() => {
              setView((prev) => ({ ...prev, snapshot64: snapRes.districts }));
            });
          })
        );
      }
      if (!hasSheltersRef.current) {
        fetches.push(
          getShelters().then((sh) => {
            hasSheltersRef.current = true;
            startTransition(() => setShelters(sh));
          })
        );
      }
      if (!hasReportsRef.current) {
        fetches.push(
          getReports().then((rep) => {
            hasReportsRef.current = true;
            startTransition(() => setReports(rep.reports));
          })
        );
      }
      Promise.allSettled(fetches).catch(() => {});
      detectGpsLocation(true);
    }, 50);

    const loadDem = () => {
      getDemGrid()
        .then((dem) => setDemGrid(dem))
        .catch(() => {});
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(loadDem, { timeout: 2500 });
    } else {
      window.setTimeout(loadDem, 1200);
    }

    return () => {
      window.clearTimeout(secondaryTimer);
      modeAbortRef.current?.abort();
      placeAbortRef.current?.abort();
      simAbortRef.current?.abort();
    };
  }, [loadLive, loadPlace, detectGpsLocation]);

  useEffect(() => {
    if (!gpsBanner) return;
    const id = window.setTimeout(() => setGpsBanner(null), 8000);
    return () => window.clearTimeout(id);
  }, [gpsBanner]);

  const activePayload = view.mode === "replay_2022" ? view.replayPayload : view.livePayload;

  const activeReplayCard = useMemo(() => {
    if (!view.replayPayload) return null;
    return (
      view.replayPayload.districts.find((d) => d.district === view.selectedDistrict) ||
      view.replayPayload.districts[0] ||
      null
    );
  }, [view.replayPayload, view.selectedDistrict]);

  const activePkg = useMemo(() => {
    if (view.mode === "replay_2022" && activeReplayCard) {
      return replayCardToPackage(activeReplayCard);
    }
    return view.locationPkg;
  }, [view.mode, activeReplayCard, view.locationPkg]);

  // Debounced What-If upstream rainfall simulation (250ms)
  useEffect(() => {
    simAbortRef.current?.abort();
    if (view.mode !== "live" || shockMm <= 0 || !view.locationPkg) {
      return;
    }

    const pkg = view.locationPkg;
    const districtKey = view.selectedDistrict || pkg.location.nearest_district;
    const card = view.livePayload?.districts.find((d) => d.district === districtKey);
    const controller = new AbortController();
    simAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setIsSimulating(true);
      try {
        const res = await simulateWhatIf(
          {
            district: districtKey,
            shock_mm: shockMm,
            base_rain_24h: card?.telemetry.rain_24h ?? pkg.flood.rain_24h,
            base_rain_72h: card?.telemetry.rain_72h ?? pkg.flood.rain_24h * 2.2,
            base_rain_7d: card?.telemetry.rain_7d ?? pkg.flood.rain_24h * 3.5,
            base_upstream_24h: card?.telemetry.upstream_rain_24h ?? pkg.flood.upstream_rain_24h,
            base_upstream_72h: card?.telemetry.upstream_rain_72h ?? pkg.flood.upstream_rain_24h * 2.1,
            base_forecast_48h: card?.telemetry.forecast_rain_48h ?? pkg.flood.forecast_rain_48h,
            base_discharge_ratio: card?.telemetry.discharge_ratio ?? pkg.flood.discharge_ratio,
            base_discharge_trend: card?.telemetry.discharge_trend_24h ?? 0,
            base_soil_moisture: card?.telemetry.soil_moisture ?? pkg.current.soil_moisture,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSimResult(res);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setSimResult(computeClientWhatIfFallback(pkg, districtKey, shockMm, card));
      } finally {
        if (!controller.signal.aborted) {
          setIsSimulating(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [shockMm, view.mode, view.selectedDistrict, view.locationPkg, view.livePayload]);

  const activeSim = view.mode === "live" && shockMm > 0 && simResult?.district === view.selectedDistrict ? simResult : null;

  const effectivePkg = useMemo(() => {
    if (!activePkg || !activeSim) return activePkg;
    return {
      ...activePkg,
      flood: {
        ...activePkg.flood,
        probability: activeSim.probability,
        level: activeSim.level,
        discharge_ratio: activeSim.discharge_ratio,
        upstream_rain_24h: activeSim.upstream_rain_24h,
        forecast_rain_48h: activeSim.forecast_rain_48h,
      },
      advisories: {
        ...activePkg.advisories,
        farming_status: {
          level: activeSim.level,
          en: activeSim.advisory_en,
          bn: activeSim.advisory_bn,
        },
      },
    };
  }, [activePkg, activeSim]);

  const effectiveDistricts = useMemo(() => {
    const base = activePayload?.districts || [];
    if (!activeSim) return base;
    return base.map((d) =>
      d.district === activeSim.district
        ? {
            ...d,
            probability: activeSim.probability,
            level: activeSim.level,
            telemetry: {
              ...d.telemetry,
              discharge_ratio: activeSim.discharge_ratio,
              upstream_rain_24h: activeSim.upstream_rain_24h,
              forecast_rain_48h: activeSim.forecast_rain_48h,
            },
          }
        : d
    );
  }, [activePayload?.districts, activeSim]);

  const effectiveSnapshot64 = useMemo(() => {
    if (view.mode !== "live") return [];
    if (!activeSim) return view.snapshot64;
    return view.snapshot64.map((s) =>
      s.district === activeSim.district
        ? {
            ...s,
            probability: activeSim.probability,
            level: activeSim.level,
            discharge_ratio: activeSim.discharge_ratio,
          }
        : s
    );
  }, [view.mode, view.snapshot64, activeSim]);

  const returnToLive = useCallback(() => {
    modeAbortRef.current?.abort();
    setView((prev) => ({
      ...prev,
      mode: "live",
      selectedDistrict: prev.liveDistrict,
    }));
    if (!view.livePayload) {
      void loadLive(false);
    }
  }, [view.livePayload, loadLive]);

  const enterReplay2022 = useCallback(async () => {
    modeAbortRef.current?.abort();
    setShockMm(0);
    setSimResult(null);
    if (view.replayPayload) {
      setView((prev) => ({
        ...prev,
        mode: "replay_2022",
        selectedDistrict: "sunamganj",
      }));
      return;
    }

    const controller = new AbortController();
    modeAbortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const rep = await getReplayData("2022_sylhet", "2022-06-17", controller.signal);
      if (controller.signal.aborted) return;
      setView((prev) => ({
        ...prev,
        mode: "replay_2022",
        replayPayload: rep,
        selectedDistrict: "sunamganj",
      }));
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load 2022 flood replay");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [view.replayPayload]);

  function toggleQuickFloodDemo() {
    if (view.mode === "replay_2022") {
      returnToLive();
    } else {
      void enterReplay2022();
    }
  }

  const activePlaceLabel = activePkg
    ? lang === "bn"
      ? activePkg.location.name_bn
      : activePkg.location.name_en
    : lang === "bn"
    ? "ঢাকা"
    : "Dhaka";

  const isUpdating = isSwitchingPlace || (loading && view.mode === "replay_2022");
  const [scrolled, setScrolled] = useState(false);
  const [calibNowTs, setCalibNowTs] = useState<number>(initialServerTs ?? 0);
  const [secondaryReady, setSecondaryReady] = useState(false);

  useEffect(() => {
    if (!effectivePkg || secondaryReady) return;
    const raf = window.requestAnimationFrame(() => {
      window.setTimeout(() => startTransition(() => setSecondaryReady(true)), 0);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [effectivePkg, secondaryReady]);

  useEffect(() => {
    const t0 = window.setTimeout(() => setCalibNowTs(Date.now()), 0);
    const id = window.setInterval(() => setCalibNowTs(Date.now()), 30_000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(id);
    };
  }, []);

  const activeFieldCalibration = useMemo(() => {
    if (!effectivePkg || view.mode !== "live" || calibNowTs === 0) return null;
    return evaluateFieldCalibration(
      reports,
      effectivePkg.location.nearest_district,
      effectivePkg.flood.level,
      effectiveDistricts,
      calibNowTs
    );
  }, [effectivePkg, view.mode, reports, effectiveDistricts, calibNowTs]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeCondition: "flood" | "winter" | "heat" | "normal" = useMemo(() => {
    if (!effectivePkg) return "flood";
    if (
      effectivePkg.flood.level !== "Low" ||
      effectivePkg.advisories.seasonal?.regime === "monsoon"
    ) {
      return "flood";
    }
    if (
      effectivePkg.advisories.seasonal?.regime === "winter" ||
      effectivePkg.current.temp_min_c < 15
    ) {
      return "winter";
    }
    if (
      effectivePkg.advisories.seasonal?.regime === "heatwave" ||
      effectivePkg.current.temp_max_c >= 35
    ) {
      return "heat";
    }
    return "normal";
  }, [effectivePkg]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-condition={activeCondition}
        className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]"
      >
        {/* Top Navigation */}
        <header
          className={`sticky top-0 z-30 border-b transition-all duration-200 ${
            scrolled
              ? "border-[var(--border-strong)] glass-header shadow-sm"
              : "border-[var(--border-hairline)] bg-[var(--bg-deep)]/90 backdrop-blur-sm"
          }`}
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 min-h-[60px] py-2 flex flex-wrap items-center justify-between gap-3">
            {/* Brand + Search + GPS */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <path
                    d="M2 7.5C4.5 5 7.5 5 10 7.5C12.5 10 15.5 10 18 7.5"
                    stroke="var(--accent)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M2 12.5C4.5 10 7.5 10 10 12.5C12.5 15 15.5 15 18 12.5"
                    stroke="var(--text-secondary)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-[17px] font-bold tracking-[-0.02em] brand-gradient-text leading-none">
                  FloodSense BD
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[10px] font-medium tracking-wider uppercase text-[var(--text-muted)]">
                  <LivePulseBeacon
                    size="sm"
                    colorVar={view.mode === "replay_2022" ? "var(--risk-high)" : "var(--risk-low)"}
                  />
                  {view.mode === "replay_2022" ? "REPLAY" : "LIVE"}
                </span>
              </div>

            <PlaceSearchBar
              activeLabel={activePlaceLabel}
              snapshot64={view.snapshot64}
              detectingGps={detectingGps}
              onDetectGps={() => detectGpsLocation(false)}
              onSelectPlace={(pl) => {
                loadPlace(pl.lat, pl.lon, pl.name_en, pl.name_bn, pl.district_key, true);
              }}
            />
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {view.mode === "replay_2022" && (
              <div className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-[var(--risk-high)]/10 border border-[var(--risk-high)]/40 text-[12px]">
                <History className="w-3.5 h-3.5 text-[var(--risk-high)] shrink-0" strokeWidth={1.5} />
                <span className="font-medium text-[var(--risk-high)]">
                  {lang === "bn" ? "রিপ্লে: জুন ২০২২ বন্যা" : "REPLAY: June 2022 Flood"}
                </span>
                <button
                  type="button"
                  onClick={returnToLive}
                  className="ml-1 px-2 py-0.5 rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[11px] font-medium hover:opacity-90 transition-opacity"
                >
                  {lang === "bn" ? "লাইভে ফিরুন" : "Return to Live"}
                </button>
              </div>
            )}

            <button
              onClick={() => loadLive(true)}
              disabled={loading || view.mode === "replay_2022"}
              title={
                view.mode === "replay_2022"
                  ? lang === "bn"
                    ? "রিপ্লে মোডে লাইভ রিফ্রেশ বন্ধ (লাইভে ফিরুন)"
                    : "Live refresh disabled during June 2022 replay"
                  : lang === "bn"
                  ? "লাইভ তথ্য রিফ্রেশ করুন"
                  : "Refresh live telemetry"
              }
              aria-label="Refresh live telemetry"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading && view.mode === "live" ? "animate-spin" : ""}`}
                strokeWidth={1.5}
              />
            </button>

            {activePayload && (
              <button
                onClick={() => setShowBenchmark(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
              >
                <span>{t.validation}</span>
                <span className="num-tabular text-[var(--text-primary)]">
                  {fmt(activePayload.model_metrics.roc_auc, 3)}
                </span>
              </button>
            )}

            {/* Bangla / English Toggle */}
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[12px]"
            >
              <button
                onClick={() => setLang("bn")}
                className={`relative h-8 px-2.5 rounded-[6px] font-medium font-bn transition-colors ${
                  lang === "bn"
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                {lang === "bn" && (
                  <motion.span
                    layoutId="lang-toggle-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-[6px] bg-[var(--bg-raised)]"
                  />
                )}
                <span className="relative z-10">বাংলা</span>
              </button>
              <button
                onClick={() => setLang("en")}
                className={`relative h-8 px-2.5 rounded-[6px] font-medium transition-colors ${
                  lang === "en"
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                {lang === "en" && (
                  <motion.span
                    layoutId="lang-toggle-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-[6px] bg-[var(--bg-raised)]"
                  />
                )}
                <span className="relative z-10">EN</span>
              </button>
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === "light" ? (
                  <motion.span
                    key="theme-dark"
                    initial={{ y: -8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 8, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Moon className="w-4 h-4" strokeWidth={1.5} />
                    <span>{t.darkMode}</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="theme-light"
                    initial={{ y: -8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 8, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Sun className="w-4 h-4" strokeWidth={1.5} />
                    <span>{t.lightMode}</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>
        {isUpdating && (
          <div
            data-testid="district-loading-bar"
            className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-[var(--border-hairline)]"
          >
            <div className="h-full w-1/3 bg-[var(--accent)] progress-glide" />
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {(isOffline || usingOfflineCache) && (
          <div
            data-testid="offline-banner"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--risk-medium)]/12 border border-[var(--risk-medium)]/35 text-[12.5px] text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <WifiOff className="w-4 h-4 text-[var(--risk-medium)] shrink-0" strokeWidth={1.75} />
              <div className="space-y-0.5">
                <div className="font-medium">{t.offlineBanner}</div>
                {(() => {
                  const offlineShelter =
                    effectivePkg?.shelters[0] ??
                    shelters.find((s) => s.district === view.selectedDistrict) ??
                    shelters[0];
                  return offlineShelter ? (
                    <div className="text-[11.5px] text-[var(--text-secondary)]">
                      {t.shelterCardTitle}:{" "}
                      {lang === "bn" ? offlineShelter.name_bn : offlineShelter.name_en}
                      {offlineShelter.distance_km !== undefined
                        ? ` (${fmt(offlineShelter.distance_km, 1)} km)`
                        : ""}
                    </div>
                  ) : null;
                })()}
              </div>
            </div>
            <a
              href="tel:999"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--risk-high)] text-white text-[12px] font-medium shrink-0 hover:opacity-90 transition-opacity"
            >
              <PhoneCall className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{t.emergency999}</span>
            </a>
          </div>
        )}
        {gpsBanner && (
          <div
            data-testid="gps-toast"
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl surface-card border-[var(--border-strong)] text-[12.5px] text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <MapPinOff className="w-4 h-4 text-[var(--risk-medium)] shrink-0" strokeWidth={1.5} />
              <span>{gpsBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setGpsBanner(null)}
              aria-label="Dismiss"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}
        {error && !(isOffline || usingOfflineCache) && (
          <div className="p-4 rounded-xl surface-card border-[var(--risk-high)] text-[13px] text-[var(--risk-high)]">
            {error}
          </div>
        )}

        {effectivePkg ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Weather + Flood Hero + Seasonal Farmer Advisories + Telegram Bot */}
            <div className="lg:col-span-7 space-y-4">
              <MotionCard immediate>
                <FarmerHeroCard
                  pkg={effectivePkg}
                  isReplay={view.mode === "replay_2022"}
                  isUpdating={isUpdating}
                  lastUpdatedAt={lastUpdatedAt}
                  shockMm={shockMm}
                  isSimulating={isSimulating}
                  hasFieldMismatch={Boolean(activeFieldCalibration?.hasMismatch)}
                  onChangeShockMm={(mm) => {
                    setShockMm(mm);
                    if (mm === 0) {
                      setSimResult(null);
                    }
                  }}
                  onToggleDemoFlood={toggleQuickFloodDemo}
                />
              </MotionCard>
              {secondaryReady && (
                <>
                  <LazySection fallback={<div className="rounded-2xl surface-card h-[180px] skeleton-shimmer" />}>
                    <MotionCard delay={0.04}>
                      <ForecastStripCard
                        hourly={effectivePkg.hourly_strip}
                        daily={effectivePkg.daily_forecast}
                        forecastRain48h={effectivePkg.flood.forecast_rain_48h}
                        isReplay={view.mode === "replay_2022"}
                        isUpdating={isUpdating}
                      />
                    </MotionCard>
                  </LazySection>
                  <LazySection fallback={<div className="rounded-2xl surface-card h-[260px] skeleton-shimmer" />}>
                    <MotionCard delay={0.06}>
                      <FarmerConditionsAndActions pkg={effectivePkg} isUpdating={isUpdating} />
                    </MotionCard>
                  </LazySection>
                  <LazySection fallback={<div className="rounded-2xl surface-card h-[160px] skeleton-shimmer" />}>
                    <MotionCard delay={0.08}>
                      <TelegramAlertCard
                        districtKey={effectivePkg.location.nearest_district}
                        districtName={
                          lang === "bn" ? effectivePkg.location.district_name_bn : effectivePkg.location.district_name_en
                        }
                      />
                    </MotionCard>
                  </LazySection>
                </>
              )}
            </div>

            {/* Right: All-64-District Interactive Map + River Hydrograph + Logical Field Reports */}
            <div className="lg:col-span-5 space-y-4">
              {secondaryReady && (
                <>
                  <LazySection
                    fallback={
                      <div className="rounded-2xl surface-card overflow-hidden p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="h-5 w-40 rounded-md skeleton-shimmer" />
                          <div className="h-7 w-28 rounded-lg skeleton-shimmer" />
                        </div>
                        <div className="h-[360px] w-full rounded-xl skeleton-shimmer" />
                      </div>
                    }
                  >
                    <MotionCard delay={0.04}>
                      <BangladeshMap
                        geojson={geojson}
                        demGrid={demGrid}
                        districts={effectiveDistricts}
                        snapshot64={effectiveSnapshot64}
                        nationwideMode={view.mode === "live"}
                        selectedDistrict={view.selectedDistrict}
                        onSelectDistrict={(key, lat, lon, nameEn, nameBn) => {
                          if (view.mode === "replay_2022") {
                            setView((prev) => ({ ...prev, selectedDistrict: key }));
                          } else if (lat !== undefined && lon !== undefined) {
                            loadPlace(lat, lon, nameEn, nameBn, key);
                          } else {
                            setView((prev) => ({
                              ...prev,
                              selectedDistrict: key,
                              liveDistrict: key,
                            }));
                          }
                        }}
                        shelters={shelters}
                        reports={reports}
                      />
                    </MotionCard>
                  </LazySection>
                  <LazySection fallback={<div className="rounded-2xl surface-card h-[240px] skeleton-shimmer" />}>
                    <MotionCard delay={0.06}>
                      <HydrographChart
                        points={effectivePkg.hydrograph}
                        riverName={effectivePkg.location.river_name}
                        upstreamName={effectivePkg.location.upstream_name}
                        hydrologyMode={effectivePkg.flood.hydrology_mode}
                        calibrationBadge={
                          lang === "bn"
                            ? effectivePkg.flood.calibration_badge_bn
                            : effectivePkg.flood.calibration_badge_en
                        }
                      />
                    </MotionCard>
                  </LazySection>
                  <LazySection fallback={<div className="rounded-2xl surface-card h-[220px] skeleton-shimmer" />}>
                    <MotionCard delay={0.1}>
                      <CrowdsourcedFeed
                        reports={reports}
                        districts={effectiveDistricts}
                        selectedDistrict={view.selectedDistrict}
                        selectedLabel={activePlaceLabel}
                        activeModelLevel={effectivePkg.flood.level}
                        onRefreshReports={refreshReports}
                      />
                    </MotionCard>
                  </LazySection>
                </>
              )}
            </div>
          </div>
        ) : (
          <DashboardSkeleton />
        )}
      </main>

      {/* Footer / Trust Section */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-deep)] px-4 sm:px-6 py-5 mt-4">
        <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Database className="w-3.5 h-3.5" strokeWidth={2} />
              </span>
              <span>{t.footerLeft}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--risk-low)]" strokeWidth={2} />
              <span>FFWC / BWDB · GloFAS · Open-Meteo</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)]">
            <span>{t.footerRight}</span>
            <a
              href="tel:999"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--risk-high)]/12 border border-[var(--risk-high)]/35 text-[var(--risk-high)] font-semibold hover:bg-[var(--risk-high)]/18 active:scale-95 transition-all"
            >
              <PhoneCall className="w-3.5 h-3.5" strokeWidth={2} />
              <span>{t.emergency999}</span>
            </a>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {showBenchmark && activePayload && (
          <BenchmarkModal
            metrics={activePayload.model_metrics}
            importances={activePayload.feature_importances}
            onClose={() => setShowBenchmark(false)}
          />
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

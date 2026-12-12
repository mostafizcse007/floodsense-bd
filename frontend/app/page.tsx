"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { History, Moon, RefreshCw, Sun } from "lucide-react";
import BangladeshMap from "@/components/BangladeshMap";
import BenchmarkModal from "@/components/BenchmarkModal";
import CrowdsourcedFeed from "@/components/CrowdsourcedFeed";
import FarmerConditionsAndActions from "@/components/FarmerConditionsAndActions";
import FarmerHeroCard from "@/components/FarmerHeroCard";
import HydrographChart from "@/components/HydrographChart";
import PlaceSearchBar from "@/components/PlaceSearchBar";
import { usePrefs } from "@/components/PreferencesProvider";
import TelegramAlertCard from "@/components/TelegramAlertCard";
import {
  getBdSnapshot,
  getDemGrid,
  getGeoJSON,
  getLiveForecast,
  getLocationPackage,
  getReplayData,
  getReports,
  getShelters,
} from "@/lib/api";
import type {
  CommunityReport,
  DemGrid,
  DistrictCard,
  ForecastPayload,
  GeoJSONCollection,
  LocationPackage,
  Shelter,
  Snapshot64District,
} from "@/lib/types";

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

export default function FloodSenseApp() {
  const { lang, setLang, theme, toggleTheme, t, fmt } = usePrefs();

  const [view, setView] = useState<DashboardViewState>({
    mode: "live",
    selectedDistrict: "dhaka",
    liveDistrict: "dhaka",
    livePayload: null,
    replayPayload: null,
    snapshot64: [],
    locationPkg: null,
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsBanner, setGpsBanner] = useState<string | null>(null);

  const [geojson, setGeojson] = useState<GeoJSONCollection | null>(null);
  const [demGrid, setDemGrid] = useState<DemGrid | null>(null);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [reports, setReports] = useState<CommunityReport[]>([]);

  const [showBenchmark, setShowBenchmark] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const modeAbortRef = useRef<AbortController | null>(null);
  const placeAbortRef = useRef<AbortController | null>(null);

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
        setView((prev) => ({
          ...prev,
          mode: switchToLive ? "live" : prev.mode,
          locationPkg: pkg,
          liveDistrict: resolvedKey,
          selectedDistrict: prev.mode === "live" || switchToLive ? resolvedKey : prev.selectedDistrict,
        }));
        setGpsBanner(null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load location forecast");
      }
    },
    []
  );

  const detectGpsLocation = useCallback(
    (silentOnDeny = false) => {
      if (typeof window === "undefined" || !("geolocation" in navigator)) {
        if (!silentOnDeny) setGpsBanner(t.gpsDenied);
        return;
      }
      setDetectingGps(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          const insideBd =
            latitude >= 20.5 && latitude <= 26.7 && longitude >= 88.0 && longitude <= 92.75;
          if (insideBd) {
            await loadPlace(latitude, longitude, undefined, undefined, undefined, !silentOnDeny);
          } else {
            if (!silentOnDeny) setGpsBanner(t.gpsOutsideBd);
            await loadPlace(23.8103, 90.4125, "Dhaka", "ঢাকা", "dhaka", !silentOnDeny);
          }
          setDetectingGps(false);
        },
        () => {
          setDetectingGps(false);
          if (!silentOnDeny) setGpsBanner(t.gpsDenied);
        },
        { timeout: 5000, maximumAge: 300000 }
      );
    },
    [loadPlace, t.gpsDenied, t.gpsOutsideBd]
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
      setView((prev) => ({
        ...prev,
        livePayload: live,
        snapshot64: snap.districts,
      }));
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load live forecast");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    Promise.all([getGeoJSON(), getDemGrid(), getShelters(), getReports()])
      .then(([gj, dem, sh, rep]) => {
        setGeojson(gj);
        setDemGrid(dem);
        setShelters(sh);
        setReports(rep.reports);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Initial load failed"));

    loadLive(false);
    loadPlace(23.8103, 90.4125, "Dhaka", "ঢাকা", "dhaka");
    detectGpsLocation(true);

    return () => {
      modeAbortRef.current?.abort();
      placeAbortRef.current?.abort();
    };
  }, [loadLive, loadPlace, detectGpsLocation]);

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

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-deep)]">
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
              <span className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text-primary)] leading-none">
                FloodSense BD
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
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading && view.mode === "live" ? "animate-spin" : ""}`}
                strokeWidth={1.5}
              />
            </button>

            {activePayload && (
              <button
                onClick={() => setShowBenchmark(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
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
                className={`h-8 px-2.5 rounded-[6px] font-medium font-bn transition-colors ${
                  lang === "bn"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                বাংলা
              </button>
              <button
                onClick={() => setLang("en")}
                className={`h-8 px-2.5 rounded-[6px] font-medium transition-colors ${
                  lang === "en"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                EN
              </button>
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {theme === "light" ? (
                <>
                  <Moon className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t.darkMode}</span>
                </>
              ) : (
                <>
                  <Sun className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t.lightMode}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {gpsBanner && (
          <div className="px-4 py-2.5 rounded-xl surface-card text-[12px] text-[var(--text-secondary)]">
            {gpsBanner}
          </div>
        )}
        {error && (
          <div className="p-4 rounded-xl surface-card border-[var(--risk-high)] text-[13px] text-[var(--risk-high)]">
            {error}
          </div>
        )}

        {activePkg ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Weather + Flood Hero + Seasonal Farmer Advisories + Telegram Bot */}
            <div className="lg:col-span-7 space-y-4">
              <FarmerHeroCard
                pkg={activePkg}
                isReplay={view.mode === "replay_2022"}
                onToggleDemoFlood={toggleQuickFloodDemo}
              />
              <FarmerConditionsAndActions pkg={activePkg} />
              <TelegramAlertCard
                districtKey={activePkg.location.nearest_district}
                districtName={
                  lang === "bn" ? activePkg.location.district_name_bn : activePkg.location.district_name_en
                }
              />
            </div>

            {/* Right: All-64-District Interactive Map + River Hydrograph + Logical Field Reports */}
            <div className="lg:col-span-5 space-y-4">
              <BangladeshMap
                geojson={geojson}
                demGrid={demGrid}
                districts={activePayload?.districts || []}
                snapshot64={view.mode === "live" ? view.snapshot64 : []}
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
              <HydrographChart
                points={activePkg.hydrograph}
                riverName={activePkg.location.river_name}
                upstreamName={activePkg.location.upstream_name}
                hydrologyMode={activePkg.flood.hydrology_mode}
                calibrationBadge={
                  lang === "bn"
                    ? activePkg.flood.calibration_badge_bn
                    : activePkg.flood.calibration_badge_en
                }
              />
              <CrowdsourcedFeed
                reports={reports}
                districts={activePayload?.districts || []}
                selectedDistrict={view.selectedDistrict}
                selectedLabel={activePlaceLabel}
                onRefreshReports={refreshReports}
              />
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-[14px] text-[var(--text-muted)]">
            {t.loadingData}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-deep)] px-6 py-3">
        <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
          <span>{t.footerLeft}</span>
          <span>{t.footerRight}</span>
        </div>
      </footer>

      {showBenchmark && activePayload && (
        <BenchmarkModal
          metrics={activePayload.model_metrics}
          importances={activePayload.feature_importances}
          onClose={() => setShowBenchmark(false)}
        />
      )}
    </div>
  );
}

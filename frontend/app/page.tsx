"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Moon, RefreshCw, Sun } from "lucide-react";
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
    },
    advisories: {
      winter: {
        level: "Low",
        en: "Monsoon cloudburst pattern (June 2022 historical replay).",
        bn: "মৌসুমি ভারী বর্ষণ পরিস্থিতি (জুন ২০২২ বন্যার ঐতিহাসিক তথ্য)।",
      },
      spray: {
        status: "Avoid",
        en: "Avoid spraying fertilizer or pesticides during heavy monsoon rain.",
        bn: "ভারী বৃষ্টির মধ্যে সার বা কীটনাশক স্প্রে করবেন না।",
      },
      voice_bn: card.role_alerts.farmer.bn,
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

export default function FloodSenseApp() {
  const { lang, setLang, theme, toggleTheme, t, fmt } = usePrefs();

  const [payload, setPayload] = useState<ForecastPayload | null>(null);
  const [snapshot64, setSnapshot64] = useState<Snapshot64District[]>([]);
  const [locationPkg, setLocationPkg] = useState<LocationPackage | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsBanner, setGpsBanner] = useState<string | null>(null);

  const [geojson, setGeojson] = useState<GeoJSONCollection | null>(null);
  const [demGrid, setDemGrid] = useState<DemGrid | null>(null);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [reports, setReports] = useState<CommunityReport[]>([]);

  const [mode, setMode] = useState<"live" | "replay">("live");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("dhaka");
  const [showBenchmark, setShowBenchmark] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshReports = useCallback(async () => {
    const r = await getReports();
    setReports(r.reports);
  }, []);

  const loadPlace = useCallback(
    async (lat: number, lon: number, nameEn?: string, nameBn?: string, districtKey?: string) => {
      try {
        const pkg = await getLocationPackage(lat, lon, nameEn, nameBn);
        setLocationPkg(pkg);
        setSelectedDistrict(districtKey || pkg.location.nearest_district);
        setGpsBanner(null);
      } catch (err) {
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
            await loadPlace(latitude, longitude);
          } else {
            if (!silentOnDeny) setGpsBanner(t.gpsOutsideBd);
            await loadPlace(23.8103, 90.4125, "Dhaka", "ঢাকা", "dhaka");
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
    setLoading(true);
    setError(null);
    try {
      const [live, snap] = await Promise.all([getLiveForecast(force), getBdSnapshot(force)]);
      setPayload(live);
      setSnapshot64(snap.districts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load live forecast");
    } finally {
      setLoading(false);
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
  }, [loadLive, loadPlace, detectGpsLocation]);

  const activeReplayCard = useMemo(() => {
    if (!payload) return null;
    return (
      payload.districts.find((d) => d.district === selectedDistrict) ||
      payload.districts[0] ||
      null
    );
  }, [payload, selectedDistrict]);

  const activePkg = useMemo(() => {
    if (mode === "replay" && activeReplayCard) {
      return replayCardToPackage(activeReplayCard);
    }
    return locationPkg;
  }, [mode, activeReplayCard, locationPkg]);

  async function toggleQuickFloodDemo() {
    if (mode === "replay") {
      setMode("live");
      await loadLive(false);
    } else {
      setLoading(true);
      try {
        const rep = await getReplayData("2022_sylhet", "2022-06-17");
        setPayload(rep);
        setMode("replay");
        setSelectedDistrict("sunamganj");
      } finally {
        setLoading(false);
      }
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
              detectingGps={detectingGps}
              onDetectGps={() => detectGpsLocation(false)}
              onSelectPlace={(pl) => {
                setMode("live");
                loadPlace(pl.lat, pl.lon, pl.name_en, pl.name_bn, pl.district_key);
              }}
            />
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {mode === "live" && (
              <button
                onClick={() => loadLive(true)}
                disabled={loading}
                aria-label="Refresh live telemetry"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
              </button>
            )}

            {payload && (
              <button
                onClick={() => setShowBenchmark(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <span>{t.validation}</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {fmt(payload.model_metrics.roc_auc, 3)}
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
                isReplay={mode === "replay"}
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
                districts={payload?.districts || []}
                snapshot64={snapshot64}
                nationwideMode={mode === "live"}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={(key, lat, lon, nameEn, nameBn) => {
                  setMode("live");
                  if (lat !== undefined && lon !== undefined) {
                    loadPlace(lat, lon, nameEn, nameBn, key);
                  } else {
                    setSelectedDistrict(key);
                  }
                }}
                shelters={shelters}
                reports={reports}
              />
              <HydrographChart
                points={activePkg.hydrograph}
                riverName={activePkg.location.river_name}
                upstreamName={activePkg.location.upstream_name}
              />
              <CrowdsourcedFeed
                reports={reports}
                districts={payload?.districts || []}
                selectedDistrict={selectedDistrict}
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

      {showBenchmark && payload && (
        <BenchmarkModal
          metrics={payload.model_metrics}
          importances={payload.feature_importances}
          onClose={() => setShowBenchmark(false)}
        />
      )}
    </div>
  );
}

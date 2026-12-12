"use client";

import React from "react";
import { CloudFog, CloudLightning, CloudRain, Droplets, Eye, Home, Snowflake, Sprout, Sun, Waves, Wind } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import type { LocationPackage } from "@/lib/types";

interface FarmerConditionsAndActionsProps {
  pkg: LocationPackage;
}

function resolveSeasonalRegime(pkg: LocationPackage, lang: "en" | "bn") {
  const dateStr = pkg.daily_forecast?.[0]?.date || pkg.hydrograph?.[0]?.date || "";
  const monthPart = dateStr.split("-")[1];
  const month = monthPart ? Number(monthPart) : new Date().getMonth() + 1;

  const { current, flood } = pkg;
  if (
    (month >= 5 && month <= 10) ||
    flood.rain_24h >= 25 ||
    flood.forecast_rain_48h >= 40 ||
    current.weather_kind === "storm"
  ) {
    return {
      title: lang === "bn" ? "বর্ষা, আকস্মিক বন্যা ও বজ্রপাত" : "Monsoon, flash flood & lightning",
      icon: <CloudLightning className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />,
    };
  }
  if (month >= 3 && month <= 5 && current.temp_max_c >= 35) {
    return {
      title: lang === "bn" ? "তাপপ্রবাহ ও কালবৈশাখী" : "Heatwave & nor'wester (Kalboishakhi)",
      icon: <Sun className="w-4 h-4 text-[var(--risk-medium)] shrink-0" strokeWidth={1.5} />,
    };
  }
  if ((month === 11 || month === 12 || month === 1 || month === 2) && current.temp_min_c < 15) {
    return {
      title: lang === "bn" ? "শীত, শৈত্যপ্রবাহ ও কুয়াশা" : "Winter, cold wave & fog",
      icon: <Snowflake className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />,
    };
  }
  return {
    title: lang === "bn" ? "কুয়াশা, শিশির ও মৌসুমি পরামর্শ" : "Fog, dew & seasonal advisory",
    icon: <CloudFog className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />,
  };
}

export default function FarmerConditionsAndActions({
  pkg,
}: FarmerConditionsAndActionsProps) {
  const { lang, t, fmt } = usePrefs();
  const { current, flood, advisories, location, shelters, sources } = pkg;
  const topShelter = shelters[0];
  const seasonal = resolveSeasonalRegime(pkg, lang);

  const ratio = flood.discharge_ratio;
  const riverStageLabel =
    ratio >= 1.0 ? t.riverDanger : ratio >= 0.78 ? t.riverRising : t.riverSafe;
  const riverBarColor =
    ratio >= 1.0
      ? "bg-[var(--risk-high)]"
      : ratio >= 0.78
      ? "bg-[var(--risk-medium)]"
      : "bg-[var(--risk-low)]";

  const floodShort =
    flood.level === "High"
      ? t.cropAdviceHigh
      : flood.level === "Medium"
      ? t.cropAdviceMedium
      : t.cropAdviceLow;

  return (
    <div className="space-y-4">
      {/* 3 Total-Package Farmer Action Cards (Seasonal + Spray/Harvest + Flood/Shelter) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
            {seasonal.icon}
            <span>{seasonal.title}</span>
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {lang === "bn" ? advisories.winter.bn : advisories.winter.en}
          </p>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
            <Sprout className="w-4 h-4 text-[var(--risk-low)] shrink-0" strokeWidth={1.5} />
            <span>{t.sprayCardTitle}</span>
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {lang === "bn" ? advisories.spray.bn : advisories.spray.en}
          </p>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
            <Home className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.5} />
            <span>{t.shelterCardTitle}</span>
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">{floodShort}</p>
          {topShelter && (
            <div className="pt-1 border-t border-[var(--border-hairline)] text-[12px] num-tabular text-[var(--accent)]">
              {lang === "bn" ? topShelter.name_bn : topShelter.name_en} ·{" "}
              {fmt(topShelter.distance_km ?? 0, 1)} km
            </div>
          )}
        </div>
      </div>

      {/* 6 Weather-App Condition Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="rounded-xl surface-card p-4 space-y-2.5">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.riverLevelTile}</span>
            <Waves className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[16px] font-medium text-[var(--text-primary)]">
              {riverStageLabel}
            </span>
            <span className="text-[12px] num-tabular text-[var(--text-secondary)]">
              {fmt(ratio, 2)}×
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
            <div
              className={`h-full rounded-full ${riverBarColor}`}
              style={{ width: `${Math.min(100, Math.max(8, ratio * 75))}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.upstreamTile}</span>
            <CloudRain className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="text-[20px] leading-none font-medium num-tabular text-[var(--accent)]">
            {fmt(flood.upstream_rain_24h, 1)}{" "}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">mm</span>
          </div>
          <div className="text-[12px] text-[var(--text-secondary)] truncate">
            {location.upstream_name}
          </div>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.humidityDewTile}</span>
            <Droplets className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="text-[20px] leading-none font-medium num-tabular text-[var(--text-primary)]">
            {fmt(current.humidity)}%
          </div>
          <div className="text-[12px] num-tabular text-[var(--text-secondary)]">
            {lang === "bn" ? "শিশির" : "Dew"} {fmt(current.dew_point_c, 1)}°C
          </div>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.windGustTile}</span>
            <Wind className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="text-[20px] leading-none font-medium num-tabular text-[var(--text-primary)]">
            {fmt(current.wind_kmh, 1)}{" "}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">km/h</span>
          </div>
          <div className="text-[12px] num-tabular text-[var(--text-secondary)]">
            {lang === "bn" ? "দমকা" : "Gusts"} {fmt(current.wind_gusts_kmh, 1)} km/h
          </div>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.visibilityTile}</span>
            <Eye className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="text-[20px] leading-none font-medium num-tabular text-[var(--text-primary)]">
            {fmt(current.visibility_km, 1)}{" "}
            <span className="text-[12px] font-normal text-[var(--text-secondary)]">km</span>
          </div>
          <div className="text-[12px] text-[var(--text-secondary)]">
            {current.visibility_km < 2.0
              ? lang === "bn"
                ? "ঘন কুয়াশা সতর্কতা"
                : "Dense fog"
              : lang === "bn"
              ? "দৃশ্যমানতা পরিষ্কার"
              : "Clear visibility"}
          </div>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <span>{t.airCropTile}</span>
            <CloudFog className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="text-[20px] leading-none font-medium num-tabular text-[var(--text-primary)]">
            {current.us_aqi !== null ? `AQI ${fmt(current.us_aqi)}` : `ET₀ ${fmt(current.et0_mm, 1)}`}
          </div>
          <div className="text-[12px] num-tabular text-[var(--text-secondary)]">
            ET₀ {fmt(current.et0_mm, 1)} mm/d · UV {fmt(current.uv_max, 0)}
          </div>
        </div>
      </div>

      {/* Multi-Source Data Attribution */}
      <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-2">
        <span>{t.sourcesLabel}:</span>
        <span>{sources.join(" · ")}</span>
      </div>
    </div>
  );
}

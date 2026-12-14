"use client";

import React from "react";
import { CloudFog, CloudLightning, CloudRain, Droplets, Eye, ExternalLink, Home, Snowflake, Sprout, Sun, Waves, Wind } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import type { LocationPackage } from "@/lib/types";

interface FarmerConditionsAndActionsProps {
  pkg: LocationPackage;
  isUpdating?: boolean;
}

interface AqiBandMeta {
  labelEn: string;
  labelBn: string;
  adviceEn: string;
  adviceBn: string;
  colorVar: string;
}

function getAqiBandMeta(aqi: number): AqiBandMeta {
  if (aqi <= 50) {
    return {
      labelEn: "Good",
      labelBn: "ভালো",
      adviceEn: "Clean air — safe for all outdoor farm work.",
      adviceBn: "বাতাস পরিষ্কার — সব ধরনের মাঠের কাজ নিরাপদ।",
      colorVar: "var(--risk-low)",
    };
  }
  if (aqi <= 100) {
    return {
      labelEn: "Moderate",
      labelBn: "সহনীয়",
      adviceEn: "Acceptable air; sensitive people pace heavy work.",
      adviceBn: "সহনীয় বাতাস; সংবেদনশীলরা ভারী কাজ ধীরে করুন।",
      colorVar: "var(--risk-medium)",
    };
  }
  if (aqi <= 150) {
    return {
      labelEn: "Unhealthy for Sensitive",
      labelBn: "সংবেদনশীলদের জন্য অস্বাস্থ্যকর",
      adviceEn: "Sensitive groups limit prolonged outdoor exertion.",
      adviceBn: "সংবেদনশীলরা দীর্ঘ সময় বাইরে পরিশ্রম কমান।",
      colorVar: "var(--aqi-sensitive)",
    };
  }
  if (aqi <= 200) {
    return {
      labelEn: "Unhealthy",
      labelBn: "অস্বাস্থ্যকর",
      adviceEn: "Reduce heavy outdoor work; wear a mask.",
      adviceBn: "বাইরে ভারী কাজ কমান ও মাস্ক ব্যবহার করুন।",
      colorVar: "var(--risk-high)",
    };
  }
  if (aqi <= 300) {
    return {
      labelEn: "Very Unhealthy",
      labelBn: "খুবই অস্বাস্থ্যকর",
      adviceEn: "Health alert: avoid strenuous outdoor labor; wear N95.",
      adviceBn: "স্বাস্থ্য সতর্কতা: বাইরে কঠোর শ্রম এড়ান ও মাস্ক পরুন।",
      colorVar: "var(--aqi-very-unhealthy)",
    };
  }
  return {
    labelEn: "Hazardous",
    labelBn: "বিপজ্জনক",
    adviceEn: "Emergency air quality — stay indoors as much as possible.",
    adviceBn: "জরুরি বায়ু সতর্কতা — যথাসম্ভব ঘরের ভেতরে থাকুন।",
    colorVar: "var(--aqi-hazardous)",
  };
}

const SHELTER_KIND_LABELS: Record<string, { en: string; bn: string }> = {
  cyclone_shelter: { en: "Cyclone shelter", bn: "ঘূর্ণিঝড় আশ্রয়কেন্দ্র" },
  flood_shelter: { en: "Flood shelter", bn: "বন্যা আশ্রয়কেন্দ্র" },
  elevated_school: { en: "Elevated school", bn: "উঁচু বিদ্যালয় কেন্দ্র" },
  hospital: { en: "Medical hub", bn: "মেডিকেল কেন্দ্র" },
  relief_hub: { en: "Relief hub", bn: "ত্রাণ কেন্দ্র" },
};

function resolveSeasonalRegime(pkg: LocationPackage, lang: "en" | "bn") {
  const seasonal = pkg.advisories.seasonal;
  if (seasonal) {
    const icon =
      seasonal.regime === "monsoon" ? (
        <span className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
          <CloudLightning className="w-4 h-4" strokeWidth={2} />
        </span>
      ) : seasonal.regime === "heatwave" ? (
        <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Sun className="w-4 h-4" strokeWidth={2} />
        </span>
      ) : seasonal.regime === "winter" ? (
        <span className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
          <Snowflake className="w-4 h-4" strokeWidth={2} />
        </span>
      ) : (
        <span className="w-7 h-7 rounded-lg bg-slate-500/15 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
          <CloudFog className="w-4 h-4" strokeWidth={2} />
        </span>
      );
    return {
      title: lang === "bn" ? seasonal.title_bn : seasonal.title_en,
      icon,
    };
  }

  const dateStr = pkg.daily_forecast?.[0]?.date || pkg.hydrograph?.[0]?.date || "";
  const monthPart = dateStr.split("-")[1];
  const month = monthPart ? Number(monthPart) : new Date().getMonth() + 1;

  const { current, flood } = pkg;
  if (
    (month >= 5 && month <= 10) ||
    flood.rain_24h >= 40 ||
    current.weather_kind === "storm"
  ) {
    return {
      title: lang === "bn" ? "বর্ষা, আকস্মিক বন্যা ও বজ্রপাত" : "Monsoon, flash flood & lightning",
      icon: (
        <span className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
          <CloudLightning className="w-4 h-4" strokeWidth={2} />
        </span>
      ),
    };
  }
  if (month >= 3 && month <= 5 && current.temp_max_c >= 35) {
    return {
      title: lang === "bn" ? "তাপপ্রবাহ ও কালবৈশাখী" : "Heatwave & nor'wester (Kalboishakhi)",
      icon: (
        <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Sun className="w-4 h-4" strokeWidth={2} />
        </span>
      ),
    };
  }
  if ((month === 11 || month === 12 || month === 1 || month === 2) && current.temp_min_c < 15) {
    return {
      title: lang === "bn" ? "শীত, শৈত্যপ্রবাহ ও কুয়াশা" : "Winter, cold wave & fog",
      icon: (
        <span className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
          <Snowflake className="w-4 h-4" strokeWidth={2} />
        </span>
      ),
    };
  }
  return {
    title: lang === "bn" ? "কুয়াশা, শিশির ও মৌসুমি পরামর্শ" : "Fog, dew & seasonal advisory",
    icon: (
      <span className="w-7 h-7 rounded-lg bg-slate-500/15 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
        <CloudFog className="w-4 h-4" strokeWidth={2} />
      </span>
    ),
  };
}

export default function FarmerConditionsAndActions({
  pkg,
  isUpdating = false,
}: FarmerConditionsAndActionsProps) {
  const { lang, t, fmt } = usePrefs();
  const { current, flood, advisories, location, shelters, sources } = pkg;
  const aqiMeta = current.us_aqi !== null ? getAqiBandMeta(current.us_aqi) : null;
  const topShelter = shelters[0];
  const seasonal = resolveSeasonalRegime(pkg, lang);
  const isDrainageIndex = flood.hydrology_mode === "drainage_index";

  const ratio = flood.discharge_ratio;
  const riverStageLabel =
    ratio >= 1.0 ? t.riverDanger : ratio >= 0.78 ? t.riverRising : t.riverSafe;
  const riverBarColor =
    ratio >= 1.0
      ? "bg-[var(--risk-high)]"
      : ratio >= 0.78
      ? "bg-[var(--risk-medium)]"
      : "bg-[var(--risk-low)]";

  const sprayBadgeClass =
    advisories.spray.status === "Avoid"
      ? "text-[var(--risk-high)] bg-[var(--risk-high)]/10"
      : advisories.spray.status === "Caution"
      ? "text-[var(--risk-medium)] bg-[var(--risk-medium)]/10"
      : "text-[var(--risk-low)] bg-[var(--risk-low)]/10";
  const sprayStatusLabel =
    advisories.spray.status === "Avoid"
      ? lang === "bn"
        ? "বন্ধ রাখুন"
        : "Avoid"
      : advisories.spray.status === "Caution"
      ? lang === "bn"
        ? "সতর্কতা"
        : "Caution"
      : lang === "bn"
      ? "উপযুক্ত"
      : "Good";

  const shelterKindLabel = topShelter
    ? lang === "bn"
      ? SHELTER_KIND_LABELS[topShelter.kind]?.bn || "আশ্রয়কেন্দ্র"
      : SHELTER_KIND_LABELS[topShelter.kind]?.en || "Safe shelter"
    : "";

  return (
    <div
      className={`space-y-4 transition-opacity duration-200 ease-craft ${
        isUpdating ? "opacity-70" : "opacity-100"
      }`}
    >
      {/* TIER 2: Farmer Action Cards (Seasonal + Crop/Spray + Nearest Safe Shelter) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl surface-card p-4 space-y-2.5">
          <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
            {seasonal.icon}
            <span>{seasonal.title}</span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {lang === "bn" ? advisories.winter.bn : advisories.winter.en}
          </p>
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" strokeWidth={2} />
              </span>
              <span>{t.sprayCardTitle}</span>
            </div>
            <span className={`text-[12px] font-medium px-2 py-0.5 rounded ${sprayBadgeClass}`}>
              {sprayStatusLabel}
            </span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {lang === "bn" ? advisories.spray.bn : advisories.spray.en}
          </p>
        </div>

        <div className="rounded-xl surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
                <span className="w-7 h-7 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <Home className="w-4 h-4" strokeWidth={2} />
                </span>
                <span>{t.shelterCardTitle}</span>
              </div>
              {shelterKindLabel && (
                <span className="text-[11px] text-[var(--text-muted)] px-2 py-0.5 rounded bg-[var(--bg-raised)]">
                  {shelterKindLabel}
                </span>
              )}
            </div>
            {topShelter ? (
              <div className="space-y-1">
                <div className="text-[13px] font-medium text-[var(--text-primary)] leading-snug">
                  {lang === "bn" ? topShelter.name_bn : topShelter.name_en}
                </div>
                <div className="text-[12px] num-tabular text-[var(--text-secondary)]">
                  {fmt(topShelter.distance_km ?? 0, 1)} km
                  {topShelter.capacity_people > 0
                    ? ` · ${t.cap}: ${fmt(topShelter.capacity_people)}`
                    : ""}
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-[var(--text-muted)]">
                {lang === "bn" ? "নিকটস্থ আশ্রয়কেন্দ্রের তথ্য নেই" : "No local shelter mapped"}
              </p>
            )}
          </div>

          {topShelter && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${topShelter.lat},${topShelter.lon}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-lg bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--accent)] active:scale-95 transition-all"
            >
              <span>{lang === "bn" ? "দিকনির্দেশনা (Maps)" : "Directions"}</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
            </a>
          )}
        </div>
      </div>

      {/* TIER 2: Secondary Hydrology Cards (River Level + Upstream Rainfall) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl surface-card p-4 space-y-2.5">
          <div className="flex items-center justify-between text-[12.5px] font-medium text-[var(--text-secondary)]">
            <span>
              {isDrainageIndex
                ? lang === "bn"
                  ? "স্থানীয় নিষ্কাশন সূচক"
                  : "Local Drainage Index"
                : t.riverLevelTile}
            </span>
            <span className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Waves className="w-4 h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[18px] font-semibold text-[var(--text-primary)]">
              {riverStageLabel}
            </span>
            <span className="text-[13px] font-medium num-tabular text-[var(--text-secondary)]">
              {isDrainageIndex ? `${fmt(Math.round(ratio * 100))}%` : `${fmt(ratio, 2)}×`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${riverBarColor}`}
              style={{ width: `${Math.min(100, Math.max(8, ratio * 75))}%` }}
            />
          </div>
          {isDrainageIndex && (
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {lang === "bn" ? "GloFAS ৫ কি.মি. · বৃষ্টি-ভিত্তিক" : "GloFAS 5km grid · Rain-weighted"}
            </div>
          )}
        </div>

        <div className="rounded-xl surface-card p-4 space-y-2.5">
          <div className="flex items-center justify-between text-[12.5px] font-medium text-[var(--text-secondary)]">
            <span>{t.upstreamTile}</span>
            <span className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CloudRain className="w-4 h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="text-[24px] leading-none font-semibold num-tabular text-teal-600 dark:text-teal-400">
            {fmt(flood.upstream_rain_24h, 1)}{" "}
            <span className="text-[13px] font-normal text-[var(--text-secondary)]">mm</span>
          </div>
          <div className="text-[12px] text-[var(--text-secondary)] truncate">
            {location.upstream_name}
          </div>
        </div>
      </div>

      {/* TIER 3: Compact Supporting Metrics Strip (AQI, Wind, Humidity, Visibility, Dew Point) */}
      <div className="rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-hairline)] px-4 py-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-0 sm:divide-x divide-[var(--border-hairline)]">
          {/* Humidity */}
          <div className="sm:pr-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Droplets className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                {lang === "bn" ? "আর্দ্রতা" : "Humidity"}
              </div>
              <div className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                {fmt(current.humidity)}%
              </div>
            </div>
          </div>

          {/* Dew Point */}
          <div className="sm:px-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-blue-500/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Snowflake className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                {lang === "bn" ? "শিশির" : "Dew point"}
              </div>
              <div className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                {fmt(current.dew_point_c, 1)}°C
              </div>
            </div>
          </div>

          {/* Wind */}
          <div className="sm:px-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Wind className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                {lang === "bn" ? "বাতাস" : "Wind"}
              </div>
              <div className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                {fmt(current.wind_kmh, 1)} <span className="text-[12px] font-normal text-[var(--text-muted)]">km/h</span>
              </div>
            </div>
          </div>

          {/* Visibility */}
          <div className="sm:px-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-slate-500/12 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Eye className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                {lang === "bn" ? "দৃশ্যমানতা" : "Visibility"}
              </div>
              <div className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                {fmt(current.visibility_km, 1)} <span className="text-[12px] font-normal text-[var(--text-muted)]">km</span>
              </div>
            </div>
          </div>

          {/* AQI */}
          <div className="col-span-2 sm:col-span-1 sm:pl-3 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <CloudFog className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                {lang === "bn" ? "বায়ু মান" : "Air quality"}
              </div>
              {current.us_aqi !== null && aqiMeta ? (
                <div className="flex items-center gap-1.5">
                  <span data-testid="aqi-badge" className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                    AQI {fmt(current.us_aqi)}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: aqiMeta.colorVar }}
                    title={lang === "bn" ? aqiMeta.labelBn : aqiMeta.labelEn}
                  />
                </div>
              ) : (
                <div className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                  ET₀ {fmt(current.et0_mm, 1)}
                </div>
              )}
            </div>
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

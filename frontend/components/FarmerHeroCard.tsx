"use client";

import React, { useEffect, useRef, useState } from "react";
import { CloudFog, CloudLightning, CloudRain, Loader2, Sun, Volume2 } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { fetchBanglaVoiceUrl } from "@/lib/api";
import { LEVEL_BN, toBnDigits } from "@/lib/i18n";
import type { LocationPackage } from "@/lib/types";

interface FarmerHeroCardProps {
  pkg: LocationPackage;
  isReplay: boolean;
  onToggleDemoFlood: () => void;
}

function WeatherGlyph({ kind }: { kind: string }) {
  if (kind === "fog") return <CloudFog className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />;
  if (kind === "storm") return <CloudLightning className="w-4 h-4 text-[var(--risk-medium)]" strokeWidth={1.5} />;
  if (kind === "rain") return <CloudRain className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />;
  return <Sun className="w-4 h-4 text-[var(--risk-medium)]" strokeWidth={1.5} />;
}

export default function FarmerHeroCard({
  pkg,
  isReplay,
  onToggleDemoFlood,
}: FarmerHeroCardProps) {
  const { lang, t, fmt } = usePrefs();
  const [stripMode, setStripMode] = useState<"hourly" | "daily">("hourly");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setAudioUrl(null);
  }, [pkg.location.name_en, pkg.flood.level, isReplay]);

  const { location, current, flood, advisories, hourly_strip, daily_forecast } = pkg;

  const verdict =
    flood.level === "High"
      ? t.verdictHigh
      : flood.level === "Medium"
      ? t.verdictMedium
      : t.verdictLow;

  const levelDot =
    flood.level === "High"
      ? "bg-[var(--risk-high)]"
      : flood.level === "Medium"
      ? "bg-[var(--risk-medium)]"
      : "bg-[var(--risk-low)]";

  const levelLabel = lang === "bn" ? LEVEL_BN[flood.level] || flood.level : flood.level;

  async function handlePlayVoice() {
    setLoadingAudio(true);
    try {
      const url = await fetchBanglaVoiceUrl(advisories.voice_bn, "bn-BD-NabanitaNeural");
      setAudioUrl(url);
      setTimeout(() => {
        audioRef.current?.play().catch(() => {});
      }, 60);
    } finally {
      setLoadingAudio(false);
    }
  }

  return (
    <div className="rounded-2xl surface-card p-6 space-y-6">
      {/* Location & Flood Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full ${levelDot}`} />
          <div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-[18px] font-medium text-[var(--text-primary)]">
                {lang === "bn" ? location.name_bn : location.name_en}
              </h1>
              <span className="text-[13px] text-[var(--text-muted)]">
                {lang === "bn" ? location.district_name_bn : location.district_name_en} · {location.river_name}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[12px] font-medium text-[var(--text-secondary)] px-2.5 py-1 rounded-[6px] bg-[var(--bg-raised)] border border-[var(--border-hairline)]">
            {levelLabel} {t.riskSuffix} · {fmt(Math.round(flood.probability * 100))}%
          </span>
          <button
            onClick={onToggleDemoFlood}
            className="h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {isReplay ? t.exitTestReplay : t.quickTestReplay}
          </button>
        </div>
      </div>

      {/* Main Weather + Flood Hero */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-baseline gap-4">
            <span className="text-[48px] leading-none font-medium font-mono tabular-nums text-[var(--text-primary)]">
              {fmt(current.temp_c, 0)}°
            </span>
            <div>
              <div className="text-[16px] font-medium text-[var(--text-primary)]">
                {lang === "bn" ? current.weather_bn : current.weather_en}
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] font-mono tabular-nums">
                {t.feelsLike} {fmt(current.feels_like_c, 0)}° · {t.highLow}{" "}
                {fmt(current.temp_max_c, 0)}° / {fmt(current.temp_min_c, 0)}°
              </div>
            </div>
          </div>
          <p className="text-[15px] font-medium text-[var(--text-primary)] pt-1">
            {verdict}
          </p>
        </div>

        {/* Bangla Voice Primary Action */}
        <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
          <button
            onClick={handlePlayVoice}
            disabled={loadingAudio}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[14px] font-medium transition-opacity ease-craft duration-150 hover:opacity-90 disabled:opacity-50"
          >
            {loadingAudio ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Volume2 className="w-4 h-4" strokeWidth={1.5} />
            )}
            <span>{t.playBanglaVoice}</span>
          </button>
        </div>
      </div>

      {audioUrl && (
        <audio ref={audioRef} controls src={audioUrl} className="w-full h-10" />
      )}

      {/* AccuWeather-Style 24h Hourly / 7-Day Strip */}
      <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px]">
            <button
              onClick={() => setStripMode("hourly")}
              className={`h-7 px-3 rounded-[6px] font-medium transition-colors ${
                stripMode === "hourly"
                  ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {t.hourlyTab}
            </button>
            <button
              onClick={() => setStripMode("daily")}
              className={`h-7 px-3 rounded-[6px] font-medium transition-colors ${
                stripMode === "daily"
                  ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {t.dailyTab}
            </button>
          </div>
          <span className="text-[12px] text-[var(--text-muted)] font-mono tabular-nums">
            {lang === "bn" ? "বৃষ্টি" : "48h rain"} {fmt(flood.forecast_rain_48h, 1)} mm
          </span>
        </div>

        {stripMode === "hourly" ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {hourly_strip.map((h) => (
              <div
                key={h.time}
                className="min-w-[68px] flex-1 flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] text-center"
              >
                <span className="text-[12px] font-mono tabular-nums text-[var(--text-muted)]">
                  {lang === "bn" ? toBnDigits(h.time) : h.time}
                </span>
                <span className="my-2">
                  <WeatherGlyph kind={h.weather_kind} />
                </span>
                <span className="text-[14px] font-medium font-mono tabular-nums text-[var(--text-primary)]">
                  {fmt(h.temp_c, 0)}°
                </span>
                <span className="mt-1 text-[11px] font-mono tabular-nums text-[var(--accent)]">
                  {fmt(h.precip_prob)}%
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {daily_forecast.map((d, idx) => {
              const label =
                idx === 0
                  ? t.todayLabel
                  : idx === 1
                  ? t.tomorrowLabel
                  : lang === "bn"
                  ? toBnDigits(d.date.slice(5))
                  : d.date.slice(5);
              return (
                <div
                  key={d.date}
                  className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] text-center"
                >
                  <span className="text-[12px] text-[var(--text-secondary)] whitespace-nowrap">
                    {label}
                  </span>
                  <span className="my-2">
                    <WeatherGlyph kind={d.weather_kind} />
                  </span>
                  <span className="text-[12px] font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                    {fmt(d.temp_max_c, 0)}° / {fmt(d.temp_min_c, 0)}°
                  </span>
                  <span className="mt-1 text-[11px] font-mono tabular-nums text-[var(--accent)]">
                    {fmt(d.precip_sum_mm, 0)}mm
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

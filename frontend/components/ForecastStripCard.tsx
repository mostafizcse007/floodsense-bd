"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import LottieWeatherIcon from "@/components/LottieWeatherIcon";
import { CRAFT_EASE, SPRING_SNAPPY } from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import { toBnDigits } from "@/lib/i18n";
import type { LocationPackage } from "@/lib/types";

interface ForecastStripCardProps {
  hourly: LocationPackage["hourly_strip"];
  daily: LocationPackage["daily_forecast"];
  forecastRain48h: number;
  isReplay: boolean;
  isUpdating?: boolean;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_BN = ["জানু", "ফেব্রু", "মার্চ", "এপ্রি", "মে", "জুন", "জুলা", "আগ", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

function formatOutlookDate(isoDate: string, lang: "en" | "bn"): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return lang === "bn" ? toBnDigits(isoDate.slice(5)) : isoDate.slice(5);
  const mIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11 || Number.isNaN(day)) {
    return lang === "bn" ? toBnDigits(isoDate.slice(5)) : isoDate.slice(5);
  }
  return lang === "bn"
    ? `${toBnDigits(day)} ${MONTHS_BN[mIdx]}`
    : `${MONTHS_EN[mIdx]} ${day}`;
}

export function WeatherGlyph({ kind }: { kind: string }) {
  return <LottieWeatherIcon kind={kind} size={28} />;
}

export default function ForecastStripCard({
  hourly,
  daily,
  forecastRain48h,
  isReplay,
  isUpdating = false,
}: ForecastStripCardProps) {
  const { lang, t, fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const [stripMode, setStripMode] = useState<"hourly" | "daily">("hourly");
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ left: false, right: false });

  const updateScrollCue = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setScrollState((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  useEffect(() => {
    if (stripMode !== "hourly") return;
    const raf = window.requestAnimationFrame(updateScrollCue);
    window.addEventListener("resize", updateScrollCue);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateScrollCue);
    };
  }, [stripMode, hourly, updateScrollCue]);

  function scrollHourly(direction: -1 | 1) {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  return (
    <div
      className={`rounded-2xl surface-card p-4 sm:p-5 space-y-3.5 transition-opacity duration-200 ease-craft ${
        isUpdating ? "opacity-75" : "opacity-100"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px]">
          <button
            type="button"
            onClick={() => setStripMode("hourly")}
            className={`relative h-7 px-3 rounded-[6px] font-medium active:scale-95 transition-all ${
              stripMode === "hourly"
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {stripMode === "hourly" && (
              <motion.span
                layoutId="hero-strip-tab"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-[6px] bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-xs"
              />
            )}
            <span className="relative z-10">{t.hourlyTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setStripMode("daily")}
            className={`relative h-7 px-3 rounded-[6px] font-medium active:scale-95 transition-all ${
              stripMode === "daily"
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {stripMode === "daily" && (
              <motion.span
                layoutId="hero-strip-tab"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-[6px] bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-xs"
              />
            )}
            <span className="relative z-10">{t.dailyTab}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[12px] text-[var(--text-muted)] num-tabular">
            {lang === "bn" ? "৪৮ ঘণ্টার বৃষ্টি" : "48h rain"} {fmt(forecastRain48h, 1)} mm
          </span>
          {stripMode === "hourly" && (scrollState.left || scrollState.right) && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                data-testid="hourly-scroll-prev"
                aria-label={t.scrollPrevHours}
                disabled={!scrollState.left}
                onClick={() => scrollHourly(-1)}
                className="w-11 h-11 sm:w-7 sm:h-7 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 transition-all"
              >
                <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                data-testid="hourly-scroll-next"
                aria-label={t.scrollNextHours}
                disabled={!scrollState.right}
                onClick={() => scrollHourly(1)}
                className="w-11 h-11 sm:w-7 sm:h-7 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 transition-all"
              >
                <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </div>

      {stripMode === "hourly" ? (
        <div className="relative">
          <div
            className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[var(--bg-card)] to-transparent z-10 transition-opacity duration-150 ${
              scrollState.left ? "opacity-100" : "opacity-0"
            }`}
          />

          <div
            ref={scrollRef}
            data-testid="hourly-strip"
            onScroll={updateScrollCue}
            className="flex gap-2 overflow-x-auto no-scrollbar snap-x snap-proximity scroll-smooth"
          >
            {hourly.map((h, idx) => (
              <motion.div
                key={h.time}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.32,
                  delay: shouldReduceMotion ? 0 : Math.min(idx * 0.04, 0.36),
                  ease: CRAFT_EASE,
                }}
                className="min-w-[76px] sm:min-w-[80px] shrink-0 snap-start flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-hairline)] text-center hover:border-[var(--border-strong)] transition-colors"
              >
                <span className="text-[11.5px] num-tabular text-[var(--text-muted)]">
                  {lang === "bn" ? toBnDigits(h.time) : h.time}
                </span>
                <span className="my-2">
                  <WeatherGlyph kind={h.weather_kind} />
                </span>
                <span className="text-[14px] font-semibold num-tabular text-[var(--text-primary)]">
                  {fmt(h.temp_c, 0)}°
                </span>
                <span className="mt-1 text-[11px] num-tabular text-[var(--accent)]">
                  {fmt(h.precip_prob)}%
                </span>
              </motion.div>
            ))}
          </div>

          <div
            className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--bg-card)] to-transparent z-10 transition-opacity duration-150 ${
              scrollState.right ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>
      ) : (
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {daily.map((d, idx) => {
            const label =
              !isReplay && idx === 0
                ? t.todayLabel
                : !isReplay && idx === 1
                ? t.tomorrowLabel
                : formatOutlookDate(d.date, lang);
            return (
              <motion.div
                key={d.date}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.32,
                  delay: shouldReduceMotion ? 0 : idx * 0.04,
                  ease: CRAFT_EASE,
                }}
                className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-hairline)] text-center hover:border-[var(--border-strong)] transition-colors"
              >
                <span className="text-[11.5px] text-[var(--text-secondary)] whitespace-nowrap">
                  {label}
                </span>
                <span className="my-2">
                  <WeatherGlyph kind={d.weather_kind} />
                </span>
                <span className="text-[12px] font-medium num-tabular text-[var(--text-primary)] whitespace-nowrap">
                  {fmt(d.temp_max_c, 0)}° / {fmt(d.temp_min_c, 0)}°
                </span>
                <span className="mt-1 text-[11px] num-tabular text-[var(--accent)]">
                  {fmt(d.precip_sum_mm, 0)}mm
                </span>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

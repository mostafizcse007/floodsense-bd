"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudFog,
  CloudLightning,
  CloudRain,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  AnimatedNumber,
  CRAFT_EASE,
  LiquidFloodGauge,
  LivePulseBeacon,
  playAlertChime,
  SPRING_SNAPPY,
  VoiceEqualizer,
  WeatherParticles,
} from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import { LEVEL_BN, toBnDigits } from "@/lib/i18n";
import type { LocationPackage } from "@/lib/types";

interface FarmerHeroCardProps {
  pkg: LocationPackage;
  isReplay: boolean;
  isUpdating?: boolean;
  lastUpdatedAt?: number | null;
  shockMm: number;
  isSimulating?: boolean;
  onChangeShockMm: (mm: number) => void;
  onToggleDemoFlood: () => void;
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

function WeatherGlyph({ kind }: { kind: string }) {
  if (kind === "fog") return <CloudFog className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />;
  if (kind === "storm") return <CloudLightning className="w-4 h-4 text-[var(--risk-medium)]" strokeWidth={1.5} />;
  if (kind === "rain") return <CloudRain className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />;
  return <Sun className="w-4 h-4 text-[var(--risk-medium)]" strokeWidth={1.5} />;
}

function resolveCatchmentLabel(basin: string, upstreamName: string, lang: "en" | "bn"): string {
  const lower = basin.toLowerCase();
  if (lower.includes("surma") || lower.includes("haor") || lower.includes("meghna")) {
    return lang === "bn" ? "মেঘালয় / চেরাপুঞ্জি" : "Meghalaya / Cherrapunji";
  }
  if (lower.includes("brahmaputra") || lower.includes("jamuna") || lower.includes("teesta")) {
    return lang === "bn" ? "আসাম / ধুবড়ী" : "Assam / Dhubri";
  }
  return upstreamName;
}

export default function FarmerHeroCard({
  pkg,
  isReplay,
  isUpdating = false,
  lastUpdatedAt = null,
  shockMm,
  isSimulating = false,
  onChangeShockMm,
  onToggleDemoFlood,
}: FarmerHeroCardProps) {
  const { lang, t, fmt } = usePrefs();
  const [stripMode, setStripMode] = useState<"hourly" | "daily">("hourly");
  const [showSimulator, setShowSimulator] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ left: false, right: false });
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    if (!lastUpdatedAt) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [lastUpdatedAt]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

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
  }, [stripMode, pkg.hourly_strip, updateScrollCue]);

  function scrollHourly(direction: -1 | 1) {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  const { location, current, flood, advisories, hourly_strip, daily_forecast, shelters } = pkg;

  const fallbackVerdict =
    flood.level === "High"
      ? t.verdictHigh
      : flood.level === "Medium"
      ? t.verdictMedium
      : t.verdictLow;
  const verdict = advisories.farming_status
    ? lang === "bn"
      ? advisories.farming_status.bn
      : advisories.farming_status.en
    : fallbackVerdict;

  const isSimulated = shockMm > 0 && !isReplay;

  const levelDot =
    flood.level === "High"
      ? "bg-[var(--risk-high)]"
      : flood.level === "Medium"
      ? "bg-[var(--risk-medium)]"
      : "bg-[var(--risk-low)]";

  const riskBadgeStyle =
    flood.level === "High"
      ? "text-[var(--risk-high)] bg-[var(--risk-high)]/12 border-[var(--risk-high)]/35"
      : flood.level === "Medium"
      ? "text-[var(--risk-medium)] bg-[var(--risk-medium)]/12 border-[var(--risk-medium)]/35"
      : "text-[var(--text-secondary)] bg-[var(--bg-raised)] border-[var(--border-hairline)]";

  const levelLabel = lang === "bn" ? LEVEL_BN[flood.level] || flood.level : flood.level;
  const catchmentLabel = resolveCatchmentLabel(location.basin, location.upstream_name, lang);

  let freshnessText: string | null = null;
  if (isReplay) {
    freshnessText = lang === "bn" ? "ঐতিহাসিক আর্কাইভ · জুন ২০২২" : "Archive · Jun 2022";
  } else if (lastUpdatedAt) {
    const mins = Math.max(0, Math.floor((nowTs - lastUpdatedAt) / 60_000));
    freshnessText = mins < 1 ? t.updatedJustNow : t.updatedMinsAgo(mins);
  }

  function toggleVoiceAlert() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const topShelter = shelters[0];
    const shelterPhrase = topShelter
      ? lang === "bn"
        ? ` নিকটস্থ আশ্রয়কেন্দ্র ${topShelter.name_bn}।`
        : ` Nearest shelter: ${topShelter.name_en}.`
      : "";
    const text =
      lang === "bn"
        ? `${location.district_name_bn}, বন্যার ঝুঁকি ${toBnDigits(Math.round(flood.probability * 100))} শতাংশ। ${verdict}${shelterPhrase}`
        : `${location.district_name_en}, flood risk ${Math.round(flood.probability * 100)} percent. ${verdict}${shelterPhrase}`;

    window.speechSynthesis.cancel();
    playAlertChime(flood.level);
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === "bn" ? "bn-BD" : "en-US";
    utter.rate = 0.96;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  }

  const ambientGlow =
    flood.level === "High"
      ? "radial-gradient(circle at 85% 15%, rgba(229, 72, 77, 0.14), transparent 55%)"
      : flood.level === "Medium"
      ? "radial-gradient(circle at 85% 15%, rgba(229, 160, 0, 0.12), transparent 55%)"
      : "radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.10), transparent 55%)";

  const pulseColor =
    flood.level === "High"
      ? "var(--risk-high)"
      : flood.level === "Medium"
      ? "var(--risk-medium)"
      : "var(--risk-low)";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl surface-card surface-card-interactive p-5 sm:p-6 space-y-5 transition-opacity duration-200 ease-craft ${
        isSimulated ? "border-[var(--risk-medium)]/50" : ""
      } ${isUpdating ? "opacity-75" : "opacity-100"}`}
    >
      {/* Subtle ambient risk-reactive glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: ambientGlow }}
      />
      <WeatherParticles kind={current.weather_kind} />

      {/* Location & Flood Status Header */}
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="mt-1.5">
            <LivePulseBeacon colorVar={pulseColor} active={flood.level !== "Low" || !isReplay} />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h1 className="text-[18px] font-medium text-[var(--text-primary)]">
                {lang === "bn" ? location.name_bn : location.name_en}
              </h1>
              <span className="text-[13px] text-[var(--text-muted)]">
                {lang === "bn" ? location.district_name_bn : location.district_name_en} · {location.river_name}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(freshnessText || isUpdating) && (
                <div
                  data-testid="freshness-badge"
                  className="inline-flex items-center gap-1.5 text-[11px] num-tabular text-[var(--text-muted)]"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" strokeWidth={1.75} />
                      <span className="text-[var(--accent)]">{t.updatingPlace}</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3" strokeWidth={1.5} />
                      <span>{freshnessText}</span>
                    </>
                  )}
                </div>
              )}
              {isSimulated && (
                <span
                  data-testid="simulation-mode-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[var(--risk-medium)]/15 border border-[var(--risk-medium)]/40 text-[10.5px] font-semibold tracking-wide text-[var(--risk-medium)] num-tabular"
                >
                  {t.simulationModeBadge} · +{fmt(shockMm)} mm
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            data-testid="hero-risk-badge"
            className={`text-[12px] font-medium px-2.5 py-1 rounded-[6px] border num-tabular transition-colors ${riskBadgeStyle}`}
          >
            {levelLabel} {t.riskSuffix} · <AnimatedNumber value={Math.round(flood.probability * 100)} suffix="%" />
          </span>
          {!isReplay && (
            <button
              type="button"
              data-testid="toggle-whatif-btn"
              onClick={() => setShowSimulator((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[12px] font-medium transition-colors ${
                showSimulator || isSimulated
                  ? "bg-[var(--bg-raised)] border-[var(--border-strong)] text-[var(--text-primary)]"
                  : "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
              <span>{t.simulateUpstreamRain}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDemoFlood}
            className="h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {isReplay ? t.exitTestReplay : t.quickTestReplay}
          </button>
        </div>
      </div>

      {/* Collapsible What-If Monsoon Simulator */}
      <AnimatePresence initial={false}>
        {showSimulator && !isReplay && (
          <motion.div
            key="whatif-panel"
            data-testid="whatif-panel"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ duration: 0.28, ease: CRAFT_EASE }}
            className="relative overflow-hidden rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)]"
          >
            <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                {t.upstreamShockHint(catchmentLabel)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {lang === "bn"
                  ? "উজানের বৃষ্টি বাড়িয়ে বন্যার ঝুঁকির তাৎক্ষণিক পরিবর্তন দেখুন"
                  : "Adjust 48h upstream rainfall shock to project flood risk & map response"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isSimulating && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" strokeWidth={1.75} />
              )}
              <span
                data-testid="whatif-shock-value"
                className="text-[13px] font-medium num-tabular text-[var(--accent)] px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)]"
              >
                +{fmt(shockMm)} mm
              </span>
              {shockMm > 0 && (
                <button
                  type="button"
                  data-testid="whatif-reset-btn"
                  onClick={() => onChangeShockMm(0)}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[11px] text-[var(--text-secondary)] transition-colors"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                  <span>{t.resetSimulation}</span>
                </button>
              )}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={300}
            step={10}
            value={shockMm}
            data-testid="whatif-slider"
            aria-label={t.simulateUpstreamRain}
            onChange={(e) => onChangeShockMm(Number(e.target.value))}
            className="w-full h-2 rounded-lg accent-[var(--accent)] cursor-pointer"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] num-tabular">
            <div className="flex flex-wrap items-center gap-1.5">
              {[0, 100, 200, 250, 300].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeShockMm(preset)}
                  className={`h-6 px-2 rounded border transition-colors ${
                    shockMm === preset
                      ? "bg-[var(--bg-raised)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium"
                      : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  +{fmt(preset)} mm
                </button>
              ))}
            </div>
            <span className="text-[var(--text-muted)]">0 – 300 mm</span>
          </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Weather + Flood Hero + Voice Alert Button */}
      <div className="relative space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-4">
            <span className="text-[48px] leading-none font-medium num-tabular text-[var(--text-primary)]">
              <AnimatedNumber value={current.temp_c} suffix="°" />
            </span>
            <div>
              <div className="text-[16px] font-medium text-[var(--text-primary)]">
                {lang === "bn" ? current.weather_bn : current.weather_en}
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] num-tabular">
                {t.feelsLike} <AnimatedNumber value={current.feels_like_c} suffix="°" /> · {t.highLow}{" "}
                {fmt(current.temp_max_c, 0)}° / {fmt(current.temp_min_c, 0)}°
              </div>
            </div>
          </div>
          <LiquidFloodGauge probability={flood.probability} level={flood.level} />
        </div>

        <div className="flex items-start justify-between gap-3 pt-0.5">
          <p data-testid="hero-verdict" className="text-[15px] font-medium text-[var(--text-primary)]">
            {verdict}
          </p>
          <button
            type="button"
            data-testid="voice-alert-btn"
            onClick={toggleVoiceAlert}
            aria-label={speaking ? t.stopListening : t.listenAlert}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[12px] font-medium shrink-0 transition-colors ${
              speaking
                ? "bg-[var(--accent)]/15 border-[var(--accent)]/50 text-[var(--accent)]"
                : "bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {speaking ? (
              <>
                <VoiceEqualizer />
                <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
              </>
            ) : (
              <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            <span>{speaking ? t.stopListening : t.listenAlert}</span>
          </button>
        </div>
      </div>

      {/* 24h Hourly / 7-Day Strip */}
      <div className="relative pt-5 border-t border-[var(--border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px]">
            <button
              type="button"
              onClick={() => setStripMode("hourly")}
              className={`relative h-7 px-3 rounded-[6px] font-medium transition-colors ${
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
              className={`relative h-7 px-3 rounded-[6px] font-medium transition-colors ${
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
              {lang === "bn" ? "বৃষ্টি" : "48h rain"} {fmt(flood.forecast_rain_48h, 1)} mm
            </span>
            {stripMode === "hourly" && (scrollState.left || scrollState.right) && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid="hourly-scroll-prev"
                  aria-label={t.scrollPrevHours}
                  disabled={!scrollState.left}
                  onClick={() => scrollHourly(-1)}
                  className="w-7 h-7 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  data-testid="hourly-scroll-next"
                  aria-label={t.scrollNextHours}
                  disabled={!scrollState.right}
                  onClick={() => scrollHourly(1)}
                  className="w-7 h-7 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>
        </div>

        {stripMode === "hourly" ? (
          <div className="relative">
            {/* Left Fade Mask */}
            <div
              className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[var(--bg-card)] to-transparent z-10 transition-opacity duration-150 ${
                scrollState.left ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* Scrollable Snap Strip */}
            <div
              ref={scrollRef}
              data-testid="hourly-strip"
              onScroll={updateScrollCue}
              className="flex gap-2 overflow-x-auto no-scrollbar snap-x snap-proximity scroll-smooth"
            >
              {hourly_strip.map((h) => (
                <div
                  key={h.time}
                  className="min-w-[74px] sm:min-w-[76px] shrink-0 snap-start flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] text-center"
                >
                  <span className="text-[12px] num-tabular text-[var(--text-muted)]">
                    {lang === "bn" ? toBnDigits(h.time) : h.time}
                  </span>
                  <span className="my-2">
                    <WeatherGlyph kind={h.weather_kind} />
                  </span>
                  <span className="text-[14px] font-medium num-tabular text-[var(--text-primary)]">
                    {fmt(h.temp_c, 0)}°
                  </span>
                  <span className="mt-1 text-[11px] num-tabular text-[var(--accent)]">
                    {fmt(h.precip_prob)}%
                  </span>
                </div>
              ))}
            </div>

            {/* Right Fade Mask */}
            <div
              className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--bg-card)] to-transparent z-10 transition-opacity duration-150 ${
                scrollState.right ? "opacity-100" : "opacity-0"
              }`}
            />
          </div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {daily_forecast.map((d, idx) => {
              const label =
                !isReplay && idx === 0
                  ? t.todayLabel
                  : !isReplay && idx === 1
                  ? t.tomorrowLabel
                  : formatOutlookDate(d.date, lang);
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
                  <span className="text-[12px] num-tabular text-[var(--text-primary)] whitespace-nowrap">
                    {fmt(d.temp_max_c, 0)}° / {fmt(d.temp_min_c, 0)}°
                  </span>
                  <span className="mt-1 text-[11px] num-tabular text-[var(--accent)]">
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

"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AnimatedNumber,
  CircularRiskGauge,
  CRAFT_EASE,
  LivePulseBeacon,
  playAlertChime,
  SafeMicroCelebration,
  VoiceEqualizer,
  WeatherParticles,
} from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import {
  computeExplainabilityFactors,
  computeProbabilityRange,
} from "@/lib/forecastInsights";
import { LEVEL_BN, toBnDigits } from "@/lib/i18n";
import type { LocationPackage } from "@/lib/types";

interface FarmerHeroCardProps {
  pkg: LocationPackage;
  isReplay: boolean;
  isUpdating?: boolean;
  lastUpdatedAt?: number | null;
  shockMm: number;
  isSimulating?: boolean;
  hasFieldMismatch?: boolean;
  onChangeShockMm: (mm: number) => void;
  onToggleDemoFlood: () => void;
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
  hasFieldMismatch = false,
  onChangeShockMm,
  onToggleDemoFlood,
}: FarmerHeroCardProps) {
  const { lang, t, fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const [showSimulator, setShowSimulator] = useState(false);
  const [showExplainability, setShowExplainability] = useState(false);
  const [speaking, setSpeaking] = useState(false);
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

  const { location, current, flood, advisories, shelters } = pkg;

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

  const riskBadgeStyle =
    flood.level === "High"
      ? "text-[var(--risk-high)] bg-[var(--risk-high)]/12 border-[var(--risk-high)]/35"
      : flood.level === "Medium"
      ? "text-[var(--risk-medium)] bg-[var(--risk-medium)]/12 border-[var(--risk-medium)]/35"
      : "text-[var(--text-secondary)] bg-[var(--bg-raised)] border-[var(--border-hairline)]";

  const levelLabel = lang === "bn" ? LEVEL_BN[flood.level] || flood.level : flood.level;
  const catchmentLabel = resolveCatchmentLabel(location.basin, location.upstream_name, lang);
  const probRange = computeProbabilityRange(flood.probability);
  const explainability = computeExplainabilityFactors(pkg);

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

  const heroTint =
    flood.level === "High"
      ? "linear-gradient(135deg, color-mix(in srgb, var(--risk-high) 14%, var(--bg-card)) 0%, color-mix(in srgb, var(--risk-high) 5%, var(--bg-card)) 55%, var(--bg-card) 100%)"
      : flood.level === "Medium"
      ? "linear-gradient(135deg, color-mix(in srgb, var(--risk-medium) 14%, var(--bg-card)) 0%, color-mix(in srgb, var(--risk-medium) 4%, var(--bg-card)) 55%, var(--bg-card) 100%)"
      : "linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, var(--bg-card)) 0%, color-mix(in srgb, var(--risk-low) 7%, var(--bg-card)) 55%, var(--bg-card) 100%)";

  const heroBorder =
    flood.level === "High"
      ? "border-[var(--risk-high)]/40"
      : flood.level === "Medium"
      ? "border-[var(--risk-medium)]/40"
      : "border-[var(--accent)]/25";

  const pulseColor =
    flood.level === "High"
      ? "var(--risk-high)"
      : flood.level === "Medium"
      ? "var(--risk-medium)"
      : "var(--risk-low)";

  const bannerTheme =
    flood.level === "High"
      ? "bg-[var(--risk-high)]/14 border-[var(--risk-high)]/45 text-[var(--text-primary)]"
      : flood.level === "Medium"
      ? "bg-[var(--risk-medium)]/14 border-[var(--risk-medium)]/45 text-[var(--text-primary)]"
      : "bg-[var(--risk-low)]/10 border-[var(--risk-low)]/35 text-[var(--text-primary)]";

  const BannerIcon =
    flood.level === "High" ? ShieldAlert : flood.level === "Medium" ? AlertTriangle : ShieldCheck;

  const isElevatedRisk = flood.level === "High" || flood.level === "Medium";
  const showWaterMotif =
    flood.level !== "Low" ||
    advisories.seasonal?.regime === "monsoon" ||
    current.weather_kind === "rain" ||
    current.weather_kind === "storm";

  return (
    <div
      style={{ background: heroTint }}
      className={`relative overflow-hidden rounded-2xl surface-card surface-card-interactive p-6 sm:p-8 space-y-6 transition-opacity duration-200 ease-craft ${heroBorder} ${
        isSimulated ? "ring-1 ring-[var(--risk-medium)]/50" : ""
      } ${isUpdating ? "opacity-75" : "opacity-100"}`}
    >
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
            {levelLabel} {t.riskSuffix} · {fmt(probRange.lowPct)}–{fmt(probRange.highPct)}%
          </span>
          {hasFieldMismatch && (
            <span
              data-testid="hero-field-mismatch-badge"
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-[6px] border border-[var(--risk-medium)]/45 bg-[var(--risk-medium)]/12 text-[var(--risk-medium)]"
            >
              <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={2} />
              <span>{lang === "bn" ? "মডেল ও মাঠ তথ্যে অমিল" : "Model & field data differ"}</span>
            </span>
          )}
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

      {/* Main Weather + Circular Risk Gauge Hero */}
      <div className="relative space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <span className="text-[56px] sm:text-[68px] leading-none font-bold tracking-tight num-tabular text-[var(--text-primary)]">
              <AnimatedNumber value={current.temp_c} suffix="°" startFromZeroOnMount />
            </span>
            <div className="space-y-1">
              <div className="text-[18px] sm:text-[20px] font-semibold text-[var(--text-primary)]">
                {lang === "bn" ? current.weather_bn : current.weather_en}
              </div>
              <div className="text-[13.5px] text-[var(--text-secondary)] num-tabular">
                {t.feelsLike} <AnimatedNumber value={current.feels_like_c} suffix="°" /> · {t.highLow}{" "}
                {fmt(current.temp_max_c, 0)}° / {fmt(current.temp_min_c, 0)}°
              </div>
              <div className="text-[12px] text-[var(--text-muted)] num-tabular">
                {lang === "bn" ? "৪৮ ঘণ্টায় বৃষ্টি" : "48h rainfall"}: {fmt(flood.forecast_rain_48h, 1)} mm
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <CircularRiskGauge
              probability={flood.probability}
              lowProb={probRange.lowProb}
              highProb={probRange.highProb}
              level={flood.level}
              levelLabel={levelLabel}
            />
            <button
              type="button"
              data-testid="toggle-explainability-btn"
              aria-expanded={showExplainability}
              onClick={() => setShowExplainability((v) => !v)}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]/85 hover:bg-[var(--bg-raised)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
            >
              <span>{lang === "bn" ? "কেন এই পূর্বাভাস?" : "Why this forecast?"}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showExplainability ? "rotate-180" : ""
                }`}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
          <span>
            {lang === "bn"
              ? "পূর্বাভাসে অনিশ্চয়তা থাকে — এই পরিসীমা সম্ভাব্য ফলাফল দেখায় (আনুমানিক পরিসীমা)"
              : "Forecasts carry uncertainty — this range shows possible outcomes (estimated range)"}
          </span>
        </p>

        {/* Collapsible Explainability Panel */}
        <AnimatePresence initial={false}>
          {showExplainability && (
            <motion.div
              key="explainability-panel"
              data-testid="explainability-panel"
              initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: CRAFT_EASE }}
              className="overflow-hidden rounded-xl bg-[var(--bg-page)]/90 border border-[var(--border-hairline)]"
            >
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    {lang === "bn" ? explainability.summaryBn : explainability.summaryEn}
                  </p>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[10.5px] text-[var(--text-muted)]"
                    title={
                      lang === "bn"
                        ? "উপলব্ধ আবহাওয়া ও নদীর তথ্য থেকে আনুমানিক অবদান"
                        : "Approximate contribution normalized from available telemetry"
                    }
                  >
                    <Info className="w-3 h-3 text-[var(--accent)]" strokeWidth={1.75} />
                    <span>{lang === "bn" ? "আনুমানিক অবদান" : "Approximate contribution"}</span>
                  </span>
                </div>

                <div className="space-y-2.5">
                  {explainability.factors.map((factor, idx) => {
                    const barColor =
                      factor.severity === "High"
                        ? "var(--risk-high)"
                        : factor.severity === "Medium"
                        ? "var(--risk-medium)"
                        : "var(--risk-low)";
                    return (
                      <div key={factor.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="text-[var(--text-secondary)]">
                            {lang === "bn" ? factor.labelBn : factor.labelEn}
                          </span>
                          <span className="font-semibold num-tabular text-[var(--text-primary)]">
                            {fmt(factor.pct)}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ backgroundColor: barColor }}
                            initial={shouldReduceMotion ? false : { width: 0 }}
                            animate={{ width: `${factor.pct}%` }}
                            transition={{
                              duration: 0.45,
                              delay: shouldReduceMotion ? 0 : idx * 0.1,
                              ease: CRAFT_EASE,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Full-Width Colored Status Banner */}
        <motion.div
          animate={
            isElevatedRisk && !shouldReduceMotion
              ? {
                  boxShadow: [
                    `0 0 0 0px color-mix(in srgb, ${pulseColor} 0%, transparent)`,
                    `0 0 18px 1px color-mix(in srgb, ${pulseColor} 28%, transparent)`,
                    `0 0 0 0px color-mix(in srgb, ${pulseColor} 0%, transparent)`,
                  ],
                }
              : undefined
          }
          transition={
            isElevatedRisk && !shouldReduceMotion
              ? { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
              : undefined
          }
          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${bannerTheme}`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${pulseColor} 18%, transparent)`,
                color: pulseColor,
              }}
            >
              <BannerIcon className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <p data-testid="hero-verdict" className="text-[14.5px] sm:text-[15.5px] font-semibold leading-snug text-[var(--text-primary)]">
                  {verdict}
                </p>
                <SafeMicroCelebration active={flood.level === "Low" && !isReplay} />
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="voice-alert-btn"
            onClick={toggleVoiceAlert}
            aria-label={speaking ? t.stopListening : t.listenAlert}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-[12px] font-semibold shrink-0 active:scale-95 transition-all ${
              speaking
                ? "bg-[var(--accent)]/18 border-[var(--accent)]/60 text-[var(--accent)]"
                : "bg-[var(--bg-card)]/85 hover:bg-[var(--bg-raised)] border-[var(--border-hairline)] text-[var(--text-primary)]"
            }`}
          >
            {speaking ? (
              <>
                <VoiceEqualizer />
                <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
              </>
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.75} />
            )}
            <span>{speaking ? t.stopListening : t.listenAlert}</span>
          </button>
        </motion.div>
      </div>

      {/* Subtle water-flow wave motif at bottom of Hero (flood/monsoon identity only) */}
      {showWaterMotif && (
        <div aria-hidden="true" className="pointer-events-none -mx-6 sm:-mx-8 -mb-6 sm:-mb-8 pt-1 opacity-30">
          <svg viewBox="0 0 600 24" preserveAspectRatio="none" className="w-full h-4">
            <path
              d="M0 14 Q 75 4, 150 14 T 300 14 T 450 14 T 600 14 L 600 24 L 0 24 Z"
              fill="var(--accent)"
              fillOpacity="0.18"
            />
            <path
              d="M0 18 Q 75 10, 150 18 T 300 18 T 450 18 T 600 18"
              fill="none"
              stroke="var(--accent)"
              strokeOpacity="0.4"
              strokeWidth="1.2"
            />
          </svg>
        </div>
      )}
    </div>
  );
}

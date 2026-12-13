"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { usePrefs } from "@/components/PreferencesProvider";
import { computeProbabilityRange } from "@/lib/forecastInsights";

export const CRAFT_EASE = [0.22, 1, 0.36, 1] as const;

export const SPRING_SMOOTH = {
  type: "spring" as const,
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
};

/**
 * Smoothly interpolates numeric values whenever `value` changes,
 * formatting through `usePrefs().fmt` so Bengali/English digits stay exact.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
  prefix = "",
  className = "",
  startFromZeroOnMount = false,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  startFromZeroOnMount?: boolean;
}) {
  const { fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const prevRef = useRef<number>(startFromZeroOnMount ? 0 : value);
  const [display, setDisplay] = useState<number>(startFromZeroOnMount ? 0 : value);

  useEffect(() => {
    if (shouldReduceMotion || !Number.isFinite(value)) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const from = Number.isFinite(prevRef.current) ? prevRef.current : 0;
    const controls = animate(from, value, {
      duration: startFromZeroOnMount && from === 0 ? 0.85 : 0.65,
      ease: CRAFT_EASE,
      onUpdate: (latest) => setDisplay(latest),
      onComplete: () => {
        prevRef.current = value;
        setDisplay(value);
      },
    });
    return () => {
      prevRef.current = value;
      controls.stop();
    };
  }, [value, shouldReduceMotion, startFromZeroOnMount]);

  return (
    <span className={`num-tabular ${className}`}>
      {prefix}
      {fmt(display, decimals)}
      {suffix}
    </span>
  );
}

/**
 * Pulsing radar beacon for live telemetry and high-risk alerts.
 */
export function LivePulseBeacon({
  colorVar = "var(--risk-low)",
  size = "md",
  active = true,
}: {
  colorVar?: string;
  size?: "sm" | "md";
  active?: boolean;
}) {
  const dim = size === "sm" ? "w-2 h-2" : "w-2.5 h-2.5";
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${dim}`}>
      {active && (
        <span
          className="absolute inset-0 rounded-full animate-ping opacity-60"
          style={{ backgroundColor: colorVar, animationDuration: "2.2s" }}
        />
      )}
      <span
        className={`relative rounded-full ${dim}`}
        style={{ backgroundColor: colorVar }}
      />
    </span>
  );
}

/**
 * Animated SVG liquid-wave flood probability gauge.
 * Water level rises smoothly with `probability` (0..1) and shifts color by risk level.
 */
export function LiquidFloodGauge({
  probability,
  level,
}: {
  probability: number;
  level: string;
}) {
  const { fmt } = usePrefs();
  const clamped = Math.max(0, Math.min(1, probability));
  const pct = Math.round(clamped * 100);
  // Map 0..1 to SVG y coordinate (viewBox 0 0 80 80): 76 (empty) -> 10 (full)
  const fillY = 74 - clamped * 62;

  const tone =
    level === "High"
      ? { stroke: "var(--risk-high)", fill: "var(--risk-high)", glow: "rgba(229,72,77,0.22)" }
      : level === "Medium"
      ? { stroke: "var(--risk-medium)", fill: "var(--risk-medium)", glow: "rgba(229,160,0,0.2)" }
      : { stroke: "var(--accent)", fill: "var(--accent)", glow: "rgba(56,189,248,0.18)" };

  return (
    <div
      className="relative w-[72px] h-[72px] shrink-0 rounded-full flex items-center justify-center"
      style={{ boxShadow: `0 0 24px ${tone.glow}` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" className="w-full h-full">
        <defs>
          <clipPath id="flood-gauge-clip">
            <circle cx="40" cy="40" r="34" />
          </clipPath>
        </defs>

        {/* Outer ring */}
        <circle
          cx="40"
          cy="40"
          r="35"
          fill="var(--bg-page)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />

        {/* Animated liquid wave */}
        <g clipPath="url(#flood-gauge-clip)">
          <motion.g
            initial={false}
            animate={{ y: fillY }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          >
            {/* Back wave */}
            <path
              d="M -80 6 Q -60 0, -40 6 T 0 6 T 40 6 T 80 6 T 120 6 T 160 6 L 160 90 L -80 90 Z"
              fill={tone.fill}
              fillOpacity="0.22"
              className="liquid-wave-slow"
            />
            {/* Front wave */}
            <path
              d="M -80 8 Q -60 14, -40 8 T 0 8 T 40 8 T 80 8 T 120 8 T 160 8 L 160 90 L -80 90 Z"
              fill={tone.fill}
              fillOpacity="0.38"
              className="liquid-wave-fast"
            />
          </motion.g>
        </g>

        {/* Progress arc */}
        <motion.circle
          cx="40"
          cy="40"
          r="35"
          fill="none"
          stroke={tone.stroke}
          strokeWidth="2.5"
          strokeLinecap="round"
          transform="rotate(-90 40 40)"
          strokeDasharray={2 * Math.PI * 35}
          initial={false}
          animate={{
            strokeDashoffset: 2 * Math.PI * 35 * (1 - clamped),
          }}
          transition={{ duration: 0.7, ease: CRAFT_EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-[16px] font-semibold leading-none num-tabular text-[var(--text-primary)]">
          {fmt(pct)}%
        </span>
      </div>
    </div>
  );
}

/**
 * Tier 1 Hero Centerpiece: Animated Circular SVG Risk Gauge.
 * Stroke-dashoffset animates smoothly on mount & updates; gradient shifts green→amber→red.
 */
export function CircularRiskGauge({
  probability,
  level,
  levelLabel,
  lowProb,
  highProb,
}: {
  probability: number;
  level: string;
  levelLabel?: string;
  lowProb?: number;
  highProb?: number;
}) {
  const { fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const range = computeProbabilityRange(probability);
  const clamped = range.midProb;
  const low = Math.max(0, Math.min(clamped, lowProb ?? range.lowProb));
  const high = Math.min(1, Math.max(clamped, highProb ?? range.highProb));
  const lowPct = Math.round(low * 100);
  const highPct = Math.max(lowPct, Math.round(high * 100));

  const r = 46;
  const circumference = 2 * Math.PI * r;
  const baseOffset = circumference * (1 - low);
  const bandLen = Math.max(2, circumference * (high - low));
  const bandOffset = -circumference * low;

  // Coordinates for the bolder central-estimate marker on the rotated(-90) ring
  const midAngle = 2 * Math.PI * clamped;
  const markerX = 60 + r * Math.cos(midAngle);
  const markerY = 60 + r * Math.sin(midAngle);

  const glowColor =
    level === "High"
      ? "rgba(229, 72, 77, 0.38)"
      : level === "Medium"
      ? "rgba(229, 160, 0, 0.34)"
      : "rgba(34, 197, 94, 0.28)";

  const badgeTextColor =
    level === "High"
      ? "text-[var(--risk-high)]"
      : level === "Medium"
      ? "text-[var(--risk-medium)]"
      : "text-[var(--risk-low)]";

  const markerColor =
    level === "High"
      ? "#dc2626"
      : level === "Medium"
      ? "#d97706"
      : "#16a34a";

  return (
    <div
      className="relative w-[124px] h-[124px] sm:w-[138px] sm:h-[138px] shrink-0 flex items-center justify-center"
      style={{
        filter: `drop-shadow(0 0 14px ${glowColor})`,
      }}
      aria-label={`${levelLabel || level} ${lowPct}-${highPct}%`}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <defs>
          <linearGradient id="flood-risk-arc-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#16a34a" />
            <stop
              offset="52%"
              stopColor={level === "Low" ? "#0d9488" : "#eab308"}
            />
            <stop
              offset="100%"
              stopColor={
                level === "High"
                  ? "#dc2626"
                  : level === "Medium"
                  ? "#d97706"
                  : "#14b8a6"
              }
            />
          </linearGradient>
        </defs>

        {/* Track */}
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="color-mix(in srgb, var(--bg-card) 65%, transparent)"
          stroke="var(--border-strong)"
          strokeWidth="9"
          strokeOpacity="0.45"
        />

        {/* Core Arc up to lower confidence bound */}
        <motion.circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="url(#flood-risk-arc-grad)"
          strokeWidth="9.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={shouldReduceMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: baseOffset }}
          transition={{ duration: 0.9, ease: CRAFT_EASE }}
        />

        {/* Shaded Uncertainty Range Arc [lowProb..highProb] */}
        <motion.circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="url(#flood-risk-arc-grad)"
          strokeWidth="9.5"
          strokeOpacity={0.34}
          strokeLinecap="round"
          strokeDasharray={`${bandLen} ${circumference}`}
          strokeDashoffset={bandOffset}
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.45, ease: CRAFT_EASE }}
        />

        {/* Bolder Central Estimate Marker */}
        <motion.circle
          cx={markerX}
          cy={markerY}
          r={4.2}
          fill="var(--bg-card)"
          stroke={markerColor}
          strokeWidth={2.5}
          initial={shouldReduceMotion ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.65, ease: CRAFT_EASE }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
        <span className="text-[19px] sm:text-[21px] font-bold leading-none tracking-tight num-tabular text-[var(--text-primary)]">
          {fmt(lowPct)}–{fmt(highPct)}%
        </span>
        {levelLabel && (
          <span className={`mt-1 text-[10px] font-semibold uppercase tracking-wider leading-none ${badgeTextColor}`}>
            {levelLabel}
          </span>
        )}
      </div>
    </div>
  );
}

const CELEBRATION_PARTICLES = [
  { angle: -65, dist: 16 },
  { angle: -25, dist: 19 },
  { angle: 15, dist: 17 },
  { angle: 155, dist: 17 },
  { angle: 195, dist: 19 },
  { angle: 235, dist: 16 },
];

/**
 * One-time subtle checkmark + particle micro-celebration when risk is Low/Safe on load.
 */
export function SafeMicroCelebration({ active }: { active: boolean }) {
  const shouldReduceMotion = useReducedMotion();
  if (!active || shouldReduceMotion) return null;

  return (
    <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0" aria-hidden="true">
      {CELEBRATION_PARTICLES.map((p, idx) => {
        const rad = (p.angle * Math.PI) / 180;
        const tx = Math.cos(rad) * p.dist;
        const ty = Math.sin(rad) * p.dist;
        return (
          <motion.span
            key={idx}
            className="absolute w-1 h-1 rounded-full bg-[var(--risk-low)]"
            initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
            animate={{
              opacity: [0, 0.95, 0],
              scale: [0.3, 1.15, 0.4],
              x: [0, tx],
              y: [0, ty],
            }}
            transition={{ duration: 0.85, delay: 0.25 + idx * 0.03, ease: CRAFT_EASE }}
          />
        );
      })}
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.38, delay: 0.15, ease: CRAFT_EASE }}
        className="w-5 h-5 rounded-full bg-[var(--risk-low)]/20 border border-[var(--risk-low)]/50 flex items-center justify-center"
      >
        <svg viewBox="0 0 16 16" className="w-3 h-3 text-[var(--risk-low)]" fill="none">
          <motion.path
            d="M3.5 8.5L6.5 11.5L12.5 5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.42, delay: 0.22, ease: CRAFT_EASE }}
          />
        </svg>
      </motion.span>
    </span>
  );
}

/**
 * Primary CTA button with cursor-following magnetic hover + glow and active:scale-95 press.
 */
export function MagneticButton({
  children,
  className = "",
  onClick,
  disabled,
  type = "button",
  "aria-label": ariaLabel,
  "data-testid": testId,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  "aria-label"?: string;
  "data-testid"?: string;
  title?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const ref = useRef<HTMLButtonElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 300, damping: 22 });
  const sy = useSpring(my, { stiffness: 300, damping: 22 });

  function handleMouseMove(e: React.MouseEvent<HTMLButtonElement>) {
    if (shouldReduceMotion || disabled || !ref.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
    mx.set(Math.max(-6, Math.min(6, dx)));
    my.set(Math.max(-5, Math.min(5, dy)));
  }

  function handleMouseLeave() {
    mx.set(0);
    my.set(0);
  }

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      data-testid={testId}
      title={title}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={shouldReduceMotion ? undefined : { x: sx, y: sy }}
      className={`active:scale-95 transition-all duration-150 ${className}`}
    >
      {children}
    </motion.button>
  );
}

/**
 * Entrance wrapper for dashboard cards with staggered reveal & subtle hover depth.
 */
export function MotionCard({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay, ease: CRAFT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const RAIN_DROPS = [
  { left: "8%", delay: "0s", duration: "1.05s" },
  { left: "16%", delay: "0.35s", duration: "0.95s" },
  { left: "26%", delay: "0.15s", duration: "1.15s" },
  { left: "38%", delay: "0.6s", duration: "1.0s" },
  { left: "49%", delay: "0.25s", duration: "0.9s" },
  { left: "61%", delay: "0.5s", duration: "1.1s" },
  { left: "72%", delay: "0.1s", duration: "0.98s" },
  { left: "83%", delay: "0.45s", duration: "1.08s" },
  { left: "92%", delay: "0.7s", duration: "0.92s" },
];

/**
 * Subtle, non-distracting weather particle overlay for the hero card.
 */
export function WeatherParticles({ kind }: { kind: string }) {
  const shouldReduceMotion = useReducedMotion();
  if (shouldReduceMotion) return null;

  if (kind === "rain" || kind === "storm") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-65"
      >
        {RAIN_DROPS.map((drop, idx) => (
          <span
            key={idx}
            className="rain-streak absolute top-0 w-[1.5px] h-5 rounded-full bg-gradient-to-b from-transparent via-[var(--accent)] to-transparent"
            style={{
              left: drop.left,
              animationDelay: drop.delay,
              animationDuration: drop.duration,
            }}
          />
        ))}
        {kind === "storm" && (
          <div className="storm-flash absolute inset-0 bg-[var(--accent)]" />
        )}
      </div>
    );
  }

  if (kind === "fog") {
    return (
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        animate={{ x: ["-4%", "4%", "-4%"] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        style={{
          background:
            "radial-gradient(ellipse at 30% 40%, rgba(163, 169, 184, 0.16), transparent 65%)",
        }}
      />
    );
  }

  return null;
}

/**
 * Animated 4-bar audio equalizer shown while voice advisory is speaking.
 */
export function VoiceEqualizer() {
  const bars = [
    { heights: ["4px", "13px", "6px", "11px", "4px"], duration: 0.75 },
    { heights: ["8px", "4px", "14px", "5px", "8px"], duration: 0.65 },
    { heights: ["5px", "12px", "4px", "13px", "5px"], duration: 0.8 },
    { heights: ["10px", "5px", "11px", "4px", "10px"], duration: 0.7 },
  ];
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
      {bars.map((b, i) => (
        <motion.span
          key={i}
          className="w-[2px] rounded-full bg-current"
          animate={{ height: b.heights }}
          transition={{ duration: b.duration, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

/**
 * Plays a gentle two-note Web Audio chime when starting a voice alert.
 */
export function playAlertChime(level: string) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = level === "High" ? [587.33, 783.99] : [440, 554.37];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.2);
    });
  } catch {
    // Ignore audio context errors if blocked by browser autoplay policy
  }
}

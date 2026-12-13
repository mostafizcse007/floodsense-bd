"use client";

import React, { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { usePrefs } from "@/components/PreferencesProvider";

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
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const { fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const prevRef = useRef<number>(value);
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    if (shouldReduceMotion || !Number.isFinite(value)) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const from = Number.isFinite(prevRef.current) ? prevRef.current : value;
    const controls = animate(from, value, {
      duration: 0.65,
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
  }, [value, shouldReduceMotion]);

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

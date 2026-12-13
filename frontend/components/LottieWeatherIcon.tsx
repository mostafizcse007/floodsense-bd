"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Cloud, CloudFog, CloudLightning, CloudRain, Sun } from "lucide-react";
import { useReducedMotion } from "motion/react";

import type { LottieProps } from "lottie-react";

const LottiePlayer = dynamic<LottieProps>(
  () => import("lottie-react").then((mod) => mod.Lottie),
  { ssr: false }
);

const lottieCache = new Map<string, object>();

function resolveLottieKey(kind: string): "sun" | "rain" | "cloud" | "fog" | "storm" {
  const k = kind.toLowerCase();
  if (k.includes("storm") || k.includes("thunder")) return "storm";
  if (k.includes("rain") || k.includes("drizzle") || k.includes("shower")) return "rain";
  if (k.includes("fog") || k.includes("mist") || k.includes("snow")) return "fog";
  if (k.includes("cloud") || k.includes("overcast")) return "cloud";
  return "sun";
}

function StaticWeatherFallback({ kind }: { kind: string }) {
  const key = resolveLottieKey(kind);
  if (key === "fog") return <CloudFog className="w-5 h-5 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  if (key === "storm") return <CloudLightning className="w-5 h-5 text-[var(--risk-medium)]" strokeWidth={1.75} />;
  if (key === "rain") return <CloudRain className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.75} />;
  if (key === "cloud") return <Cloud className="w-5 h-5 text-[var(--text-secondary)]" strokeWidth={1.75} />;
  return <Sun className="w-5 h-5 text-[var(--risk-medium)]" strokeWidth={1.75} />;
}

export default function LottieWeatherIcon({
  kind,
  size = 28,
}: {
  kind: string;
  size?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const key = resolveLottieKey(kind);
  const [animData, setAnimData] = useState<object | null>(() => lottieCache.get(key) ?? null);
  const resolvedData = lottieCache.get(key) ?? animData;

  useEffect(() => {
    if (shouldReduceMotion || lottieCache.has(key)) return;
    let cancelled = false;
    fetch(`/lottie/${key}.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && !cancelled) {
          lottieCache.set(key, data);
          setAnimData(data);
        }
      })
      .catch(() => {
        // Fallback to Lucide SVG icon silently
      });
    return () => {
      cancelled = true;
    };
  }, [key, shouldReduceMotion]);

  if (shouldReduceMotion || !resolvedData) {
    return (
      <span
        className="inline-flex items-center justify-center"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <StaticWeatherFallback kind={kind} />
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <LottiePlayer
        src={resolvedData}
        loop
        autoplay
        style={{ width: size, height: size }}
      />
    </span>
  );
}

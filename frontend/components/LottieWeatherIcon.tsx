"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Cloud, CloudFog, CloudLightning, CloudRain, Sun } from "lucide-react";
import { useReducedMotion } from "motion/react";

import type { LottieProps } from "lottie-react";

const LottiePlayer = dynamic<LottieProps>(
  () => import("lottie-react").then((mod) => mod.Lottie),
  { ssr: false }
);

const lottieCache = new Map<string, object>();
const pendingFetches = new Map<string, Promise<object | null>>();

function fetchLottieJson(key: string): Promise<object | null> {
  if (lottieCache.has(key)) return Promise.resolve(lottieCache.get(key)!);
  const existing = pendingFetches.get(key);
  if (existing) return existing;
  const req = fetch(`/lottie/${key}.json`)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data) lottieCache.set(key, data);
      return data as object | null;
    })
    .catch(() => null)
    .finally(() => pendingFetches.delete(key));
  pendingFetches.set(key, req);
  return req;
}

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
  const clonedData = useMemo(
    () => (resolvedData ? structuredClone(resolvedData) : null),
    [resolvedData]
  );
  const hostRef = React.useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (shouldReduceMotion || lottieCache.has(key)) return;
    let cancelled = false;
    let timerId: number | null = null;
    let idleId: number | null = null;

    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const startFetch = () => {
      const load = () => {
        fetchLottieJson(key).then((data) => {
          if (data && !cancelled) setAnimData(data);
        });
      };
      if (typeof w.requestIdleCallback === "function") {
        idleId = w.requestIdleCallback(load, { timeout: 1800 });
      } else {
        timerId = window.setTimeout(load, 1400);
      }
    };

    const el = hostRef.current;
    if (el && typeof IntersectionObserver !== "undefined") {
      let triggered = false;
      const fireOnce = () => {
        if (triggered) return;
        triggered = true;
        obs.disconnect();
        window.removeEventListener("pointerdown", onInteract);
        window.removeEventListener("scroll", onInteract);
        startFetch();
      };
      const onInteract = () => fireOnce();
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            window.addEventListener("pointerdown", onInteract, { once: true, passive: true });
            window.addEventListener("scroll", onInteract, { once: true, passive: true });
            timerId = window.setTimeout(fireOnce, 1800);
          }
        },
        { rootMargin: "120px" }
      );
      obs.observe(el);
      return () => {
        cancelled = true;
        obs.disconnect();
        window.removeEventListener("pointerdown", onInteract);
        window.removeEventListener("scroll", onInteract);
        if (idleId !== null) w.cancelIdleCallback?.(idleId);
        if (timerId !== null) window.clearTimeout(timerId);
      };
    }

    startFetch();
    return () => {
      cancelled = true;
      if (idleId !== null) w.cancelIdleCallback?.(idleId);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [key, shouldReduceMotion]);

  if (shouldReduceMotion || !clonedData) {
    return (
      <span
        ref={hostRef}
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
      ref={hostRef}
      className="inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <LottiePlayer
        key={key}
        src={clonedData}
        loop
        autoplay
        style={{ width: size, height: size }}
      />
    </span>
  );
}

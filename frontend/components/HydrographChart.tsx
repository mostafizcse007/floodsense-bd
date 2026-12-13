"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CRAFT_EASE } from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import { toBnDigits } from "@/lib/i18n";
import type { HydrographPoint } from "@/lib/types";

interface HydrographChartProps {
  points: HydrographPoint[];
  riverName: string;
  upstreamName: string;
  hydrologyMode?: "river_gauge" | "drainage_index";
  calibrationBadge?: string;
}

export default function HydrographChart({
  points,
  riverName,
  upstreamName,
  hydrologyMode = "river_gauge",
  calibrationBadge,
}: HydrographChartProps) {
  const { lang, t, fmt } = usePrefs();
  const shouldReduceMotion = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) return null;

  const isDrainage = hydrologyMode === "drainage_index";
  const W = 540;
  const H = 228;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const danger = points[0]?.danger_threshold_m3s || 1000;
  const toVal = (q: number) => (isDrainage ? (q / Math.max(danger, 0.1)) * 100 : q);
  const dangerVal = isDrainage ? 100 : danger;

  const maxQ = Math.max(
    dangerVal * 1.15,
    ...points.map((p) => Math.max(toVal(p.discharge_max_m3s), toVal(p.discharge_m3s)))
  );

  const xFor = (i: number) =>
    padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yForQ = (q: number) =>
    padT + plotH - (q / Math.max(maxQ, 1)) * plotH;

  const maxRain = Math.max(30, ...points.map((p) => Math.max(p.rain_mm, p.upstream_rain_mm)));

  const dischargePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xFor(i).toFixed(1)},${yForQ(toVal(p.discharge_m3s)).toFixed(1)}`)
    .join(" ");

  const firstForecastIdx = points.findIndex((p) => p.is_forecast);
  const bandStartIdx = firstForecastIdx > 0 ? firstForecastIdx - 1 : firstForecastIdx;
  const forecastBandSlice = bandStartIdx >= 0 ? points.slice(bandStartIdx) : [];

  let forecastEnsembleArea: string | null = null;
  if (forecastBandSlice.length >= 2) {
    const upperPts = forecastBandSlice.map((p, sliceIdx) => {
      const i = bandStartIdx + sliceIdx;
      const upper = p.is_forecast ? Math.max(p.discharge_max_m3s, p.discharge_m3s) : p.discharge_m3s;
      return `${xFor(i).toFixed(1)},${yForQ(toVal(upper)).toFixed(1)}`;
    });
    const lowerPts = [...forecastBandSlice].reverse().map((p, revI) => {
      const i = bandStartIdx + (forecastBandSlice.length - 1 - revI);
      const lowerRaw = !p.is_forecast
        ? p.discharge_m3s
        : p.discharge_mean_m3s < p.discharge_m3s
        ? p.discharge_mean_m3s
        : Math.max(0, p.discharge_m3s - (p.discharge_max_m3s - p.discharge_m3s) * 0.6);
      return `${xFor(i).toFixed(1)},${yForQ(toVal(lowerRaw)).toFixed(1)}`;
    });
    forecastEnsembleArea = `M${upperPts.join(" L")} L${lowerPts.join(" L")} Z`;
  }

  const dangerY = yForQ(dangerVal);
  const active =
    hoverIdx !== null
      ? points[hoverIdx]
      : points[Math.max(0, (firstForecastIdx === -1 ? points.length : firstForecastIdx) - 1)];

  const headerTitle = isDrainage
    ? lang === "bn"
      ? `স্থানীয় বৃষ্টি ও নিষ্কাশন সূচক (${riverName})`
      : `Local Rainfall & Drainage Index (${riverName})`
    : t.hydrographTitle(riverName);

  return (
    <div className="rounded-2xl surface-card surface-card-interactive p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-medium text-[var(--text-primary)]">
              {headerTitle}
            </h3>
            {isDrainage && calibrationBadge && (
              <span className="text-[10.5px] px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-muted)]">
                {calibrationBadge}
              </span>
            )}
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">
            {t.upstreamCatchment(upstreamName)}
          </p>
        </div>
        {active && (
          <div className="text-[12px] num-tabular text-[var(--text-secondary)]">
            <span className="text-[var(--text-muted)]">
              {lang === "bn" ? toBnDigits(active.date.slice(5)) : active.date.slice(5)}
            </span>{" "}
            <span className="text-[var(--text-primary)] font-medium">
              {isDrainage
                ? `${fmt(Math.round(toVal(active.discharge_m3s)))}% ${lang === "bn" ? "সূচক" : "index"}`
                : `${fmt(active.discharge_m3s)} m³/s`}
            </span>{" "}
            <span>· {fmt(active.rain_mm || active.upstream_rain_mm, 1)} mm</span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const q = maxQ * frac;
          const y = yForQ(q);
          return (
            <g key={frac}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth={0.75}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="text-[10px] fill-[var(--text-muted)] num-tabular"
              >
                {isDrainage
                  ? `${fmt(Math.round(q))}%`
                  : q >= 1000
                  ? `${fmt(q / 1000, 1)}k`
                  : fmt(Math.round(q))}
              </text>
            </g>
          );
        })}

        {points.map((p, i) => {
          const x = xFor(i);
          const barW = Math.max(4, plotW / points.length / 3.4);
          const hUp = (p.upstream_rain_mm / maxRain) * (plotH * 0.28);
          const hLoc = (p.rain_mm / maxRain) * (plotH * 0.28);
          return (
            <g key={`rain-${p.date}`}>
              <rect
                x={x - barW - 0.5}
                y={padT + plotH - hUp}
                width={barW}
                height={hUp}
                fill="var(--accent)"
                opacity={0.28}
                rx={1}
              />
              <rect
                x={x + 0.5}
                y={padT + plotH - hLoc}
                width={barW}
                height={hLoc}
                fill="var(--text-muted)"
                opacity={0.28}
                rx={1}
              />
            </g>
          );
        })}

        {firstForecastIdx > 0 && (
          <rect
            x={xFor(firstForecastIdx - 1)}
            y={padT}
            width={W - padR - xFor(firstForecastIdx - 1)}
            height={plotH}
            fill="var(--text-primary)"
            opacity={0.03}
          />
        )}

        {forecastEnsembleArea && (
          <motion.path
            key={`area-${riverName}-${points.length}`}
            data-testid="hydrograph-confidence-band"
            d={forecastEnsembleArea}
            fill="var(--accent)"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 0.2 }}
            transition={{
              duration: 0.5,
              delay: shouldReduceMotion ? 0 : 0.72,
              ease: CRAFT_EASE,
            }}
          />
        )}

        <motion.g
          key={`danger-${riverName}-${points.length}`}
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.42, ease: CRAFT_EASE }}
        >
          <line
            x1={padL}
            x2={W - padR}
            y1={dangerY}
            y2={dangerY}
            stroke="var(--risk-high)"
            strokeOpacity={0.8}
            strokeWidth={1.1}
            strokeDasharray="4 3"
          />
          <text
            x={W - padR - 2}
            y={dangerY - 5}
            textAnchor="end"
            className="text-[10px] fill-[var(--risk-high)] num-tabular font-medium"
          >
            {isDrainage
              ? lang === "bn"
                ? "নিষ্কাশন সীমা ১০০% (p95)"
                : "Drainage Ref 100% (p95)"
              : `${t.danger} ${danger >= 1000 ? `${fmt(danger / 1000, 1)}k` : fmt(Math.round(danger))} m³/s`}
          </text>
        </motion.g>

        <AnimatePresence>
          {hoverIdx !== null && points[hoverIdx] && (
            <motion.g
              key="hydro-crosshair"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none"
            >
              <motion.line
                animate={{ x1: xFor(hoverIdx), x2: xFor(hoverIdx) }}
                transition={{ duration: 0.12, ease: CRAFT_EASE }}
                y1={padT}
                y2={padT + plotH}
                stroke="var(--accent)"
                strokeOpacity={0.65}
                strokeWidth={1.2}
                strokeDasharray="2.5 2.5"
              />
              {(() => {
                const pt = points[hoverIdx];
                const px = xFor(hoverIdx);
                const py = yForQ(toVal(pt.discharge_m3s));
                const boxW = 104;
                const boxH = 34;
                const boxX = px + boxW + 10 > W - padR ? px - boxW - 8 : px + 8;
                const boxY = Math.max(padT + 2, Math.min(py - boxH / 2, padT + plotH - boxH - 2));
                return (
                  <motion.g
                    animate={{ x: boxX, y: boxY }}
                    transition={{ duration: 0.12, ease: CRAFT_EASE }}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={boxW}
                      height={boxH}
                      rx={6}
                      fill="var(--bg-card)"
                      fillOpacity={0.96}
                      stroke="var(--border-strong)"
                      strokeWidth={1}
                    />
                    <text x={8} y={13} className="text-[9.5px] fill-[var(--text-muted)] num-tabular">
                      {lang === "bn" ? toBnDigits(pt.date.slice(5)) : pt.date.slice(5)}
                    </text>
                    <text x={8} y={26} className="text-[10.5px] font-semibold fill-[var(--text-primary)] num-tabular">
                      {isDrainage
                        ? `${fmt(Math.round(toVal(pt.discharge_m3s)))}%`
                        : `${fmt(pt.discharge_m3s)} m³/s`}
                    </text>
                  </motion.g>
                );
              })()}
            </motion.g>
          )}
        </AnimatePresence>

        <motion.path
          key={`line-${riverName}-${points.length}`}
          d={dischargePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.85, ease: CRAFT_EASE }}
        />

        {points.map((p, i) => {
          const x = xFor(i);
          const y = yForQ(toVal(p.discharge_m3s));
          const isDanger = p.discharge_m3s >= danger;
          return (
            <g key={p.date}>
              <circle
                cx={x}
                cy={y}
                r={hoverIdx === i ? 4 : 2.2}
                fill={isDanger ? "var(--risk-high)" : "var(--accent)"}
                stroke="var(--bg-page)"
                strokeWidth={1}
              />
              {(i % 2 === 0 || i === points.length - 1) && (
                <text
                  x={x}
                  y={H - 6}
                  textAnchor="middle"
                  className="text-[10px] fill-[var(--text-muted)] num-tabular"
                >
                  {lang === "bn" ? toBnDigits(p.date.slice(5)) : p.date.slice(5)}
                </text>
              )}
              <rect
                x={x - plotW / points.length / 2}
                y={padT}
                width={plotW / points.length}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-4 text-[12px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[var(--accent)]" /> {t.legendDischarge}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[var(--accent)] opacity-25 rounded-xs" /> {t.legendEnsemble}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[var(--accent)] opacity-40 rounded-xs" /> {t.legendUpRain}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[var(--text-muted)] opacity-40 rounded-xs" /> {t.legendLocalRain}
        </span>
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">
        {lang === "bn"
          ? "পূর্বাভাসে অনিশ্চয়তা থাকে — ছায়াযুক্ত পরিসীমা ভবিষ্যতের সম্ভাব্য ফলাফল দেখায় (অতীতের মান কঠিন রেখায়)"
          : "Forecasts carry uncertainty — the shaded band shows possible future outcomes (past observed values stay solid)"}
      </p>
    </div>
  );
}

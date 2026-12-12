"use client";

import React, { useState } from "react";
import { usePrefs } from "@/components/PreferencesProvider";
import { toBnDigits } from "@/lib/i18n";
import type { HydrographPoint } from "@/lib/types";

interface HydrographChartProps {
  points: HydrographPoint[];
  riverName: string;
  upstreamName: string;
}

export default function HydrographChart({
  points,
  riverName,
  upstreamName,
}: HydrographChartProps) {
  const { lang, t, fmt } = usePrefs();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) return null;

  const W = 540;
  const H = 228;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const danger = points[0]?.danger_threshold_m3s || 1000;
  const maxQ = Math.max(
    danger * 1.15,
    ...points.map((p) => Math.max(p.discharge_max_m3s, p.discharge_m3s))
  );

  const xFor = (i: number) =>
    padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yForQ = (q: number) =>
    padT + plotH - (q / Math.max(maxQ, 1)) * plotH;

  const maxRain = Math.max(30, ...points.map((p) => Math.max(p.rain_mm, p.upstream_rain_mm)));

  const dischargePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xFor(i).toFixed(1)},${yForQ(p.discharge_m3s).toFixed(1)}`)
    .join(" ");

  const upperPts = points.map((p, i) => `${xFor(i).toFixed(1)},${yForQ(p.discharge_max_m3s).toFixed(1)}`);
  const lowerPts = [...points]
    .reverse()
    .map((p, revI) => {
      const i = points.length - 1 - revI;
      return `${xFor(i).toFixed(1)},${yForQ(Math.min(p.discharge_m3s, p.discharge_mean_m3s)).toFixed(1)}`;
    });
  const ensembleArea = `M${upperPts.join(" L")} L${lowerPts.join(" L")} Z`;

  const dangerY = yForQ(danger);
  const firstForecastIdx = points.findIndex((p) => p.is_forecast);
  const active =
    hoverIdx !== null
      ? points[hoverIdx]
      : points[Math.max(0, (firstForecastIdx === -1 ? points.length : firstForecastIdx) - 1)];

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-medium text-[var(--text-primary)]">
            {t.hydrographTitle(riverName)}
          </h3>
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
              {fmt(active.discharge_m3s)} m³/s
            </span>{" "}
            <span>· {fmt(active.upstream_rain_mm, 1)} mm</span>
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
                {q >= 1000 ? `${fmt(q / 1000, 1)}k` : fmt(Math.round(q))}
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

        <path d={ensembleArea} fill="var(--accent)" opacity={0.16} />

        <line
          x1={padL}
          x2={W - padR}
          y1={dangerY}
          y2={dangerY}
          stroke="var(--risk-high)"
          strokeOpacity={0.8}
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <text
          x={W - padR - 2}
          y={dangerY - 5}
          textAnchor="end"
          className="text-[10px] fill-[var(--risk-high)] num-tabular"
        >
          {t.danger} {danger >= 1000 ? `${fmt(danger / 1000, 1)}k` : fmt(Math.round(danger))} m³/s
        </text>

        <path d={dischargePath} fill="none" stroke="var(--accent)" strokeWidth={1.85} />

        {points.map((p, i) => {
          const x = xFor(i);
          const y = yForQ(p.discharge_m3s);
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
    </div>
  );
}

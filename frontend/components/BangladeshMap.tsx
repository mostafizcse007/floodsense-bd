"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CloudRain, Home, MapPin, Waves } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { LEVEL_BN } from "@/lib/i18n";
import type {
  CommunityReport,
  DemGrid,
  DistrictCard,
  GeoFeature,
  GeoJSONCollection,
  Shelter,
  Snapshot64District,
} from "@/lib/types";

interface BangladeshMapProps {
  geojson: GeoJSONCollection | null;
  demGrid: DemGrid | null;
  districts: DistrictCard[];
  snapshot64?: Snapshot64District[];
  selectedDistrict: string;
  onSelectDistrict: (key: string, lat?: number, lon?: number, nameEn?: string, nameBn?: string) => void;
  shelters: Shelter[];
  reports: CommunityReport[];
  nationwideMode?: boolean;
}

const MIN_LON = 87.8;
const MAX_LON = 92.85;
const MIN_LAT = 20.6;
const MAX_LAT = 26.85;
const COS_LAT = Math.cos((24.0 * Math.PI) / 180);

const SVG_W = 640;
const SVG_H = 740;
const PAD = 24;

function project(lon: number, lat: number): [number, number] {
  const geoW = (MAX_LON - MIN_LON) * COS_LAT;
  const geoH = MAX_LAT - MIN_LAT;
  const scale = Math.min((SVG_W - 2 * PAD) / geoW, (SVG_H - 2 * PAD) / geoH);
  const offsetX = (SVG_W - geoW * scale) / 2;
  const offsetY = (SVG_H - geoH * scale) / 2;
  return [
    offsetX + (lon - MIN_LON) * COS_LAT * scale,
    offsetY + (MAX_LAT - lat) * scale,
  ];
}

function ringToPath(ring: number[][]): string {
  return (
    ring
      .map(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ") + " Z"
  );
}

function featureToPath(feat: GeoFeature): string {
  const { type, coordinates } = feat.geometry;
  if (type === "Polygon") {
    return (coordinates as number[][][]).map(ringToPath).join(" ");
  }
  return (coordinates as number[][][][]).flatMap((poly) => poly.map(ringToPath)).join(" ");
}

function levelToFill(level?: string): string {
  if (!level) return "var(--map-land)";
  if (level === "High") return "var(--map-high)";
  if (level === "Medium") return "var(--map-medium)";
  return "var(--map-low)";
}

export default function BangladeshMap({
  geojson,
  demGrid,
  districts,
  snapshot64 = [],
  selectedDistrict,
  onSelectDistrict,
  shelters,
  reports,
  nationwideMode = false,
}: BangladeshMapProps) {
  const { lang, t, fmt } = usePrefs();
  const [hovered, setHovered] = useState<{
    name: string;
    card?: DistrictCard;
    snap?: Snapshot64District;
    x: number;
    y: number;
  } | null>(null);
  const [showUpstream, setShowUpstream] = useState(true);
  const [showDem, setShowDem] = useState(true);
  const [showShelters, setShowShelters] = useState(false);
  const [showReports, setShowReports] = useState(true);

  useEffect(() => {
    setHovered(null);
  }, [nationwideMode]);

  const byKey = useMemo(() => {
    const m = new Map<string, DistrictCard>();
    for (const d of districts) m.set(d.district, d);
    return m;
  }, [districts]);

  const snapByKey = useMemo(() => {
    const m = new Map<string, Snapshot64District>();
    for (const s of snapshot64) m.set(s.district, s);
    return m;
  }, [snapshot64]);

  const paths = useMemo(() => {
    if (!geojson) return [];
    return geojson.features.map((feat) => ({
      name: feat.properties.shapeName,
      nameBn: feat.properties.name_bn,
      key: feat.properties.district_key,
      d: featureToPath(feat),
    }));
  }, [geojson]);

  const toggles = [
    {
      id: "upstream",
      label: t.upstreamBasins,
      active: showUpstream,
      toggle: () => setShowUpstream((v) => !v),
      icon: <CloudRain className="w-4 h-4" strokeWidth={1.5} />,
    },
    {
      id: "dem",
      label: t.elevationZones,
      active: showDem,
      toggle: () => setShowDem((v) => !v),
      icon: <Waves className="w-4 h-4" strokeWidth={1.5} />,
    },
    {
      id: "shelters",
      label: t.sheltersLayer(shelters.length),
      active: showShelters,
      toggle: () => setShowShelters((v) => !v),
      icon: <Home className="w-4 h-4" strokeWidth={1.5} />,
    },
    {
      id: "reports",
      label: t.reportsLayer(reports.length),
      active: showReports,
      toggle: () => setShowReports((v) => !v),
      icon: <MapPin className="w-4 h-4" strokeWidth={1.5} />,
    },
  ];

  return (
    <div className="flex flex-col rounded-2xl surface-card overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[var(--border-hairline)]">
        <div>
          <h2 className="text-[14px] font-medium text-[var(--text-primary)]">
            {t.basinMapTitle}
          </h2>
          <p className="text-[12px] text-[var(--text-muted)]">
            {nationwideMode && snapshot64.length >= 64 ? t.all64MapSub : t.basinMapSub}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {toggles.map((item) => (
            <button
              key={item.id}
              onClick={item.toggle}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[12px] font-medium transition-colors ease-craft duration-150 ${
                item.active
                  ? "bg-[var(--bg-raised)] border-[var(--border-strong)] text-[var(--text-primary)]"
                  : "bg-transparent border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <span className={item.active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative bg-[var(--map-bg)] min-h-[460px] flex items-center justify-center">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-full max-h-[580px] select-none"
          onMouseLeave={() => setHovered(null)}
        >
          {[21, 22, 23, 24, 25, 26].map((lat) => {
            const [, y] = project(MIN_LON, lat);
            return (
              <line
                key={`lat-${lat}`}
                x1={0}
                x2={SVG_W}
                y1={y}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth={0.75}
              />
            );
          })}
          {[88, 89, 90, 91, 92].map((lon) => {
            const [x] = project(lon, MIN_LAT);
            return (
              <line
                key={`lon-${lon}`}
                y1={0}
                y2={SVG_H}
                x1={x}
                x2={x}
                stroke="var(--border-hairline)"
                strokeWidth={0.75}
              />
            );
          })}

          <g data-mode={nationwideMode ? "live" : "replay"}>
            {paths.map((p) => {
              const card = p.key ? byKey.get(p.key) : undefined;
              const snap = nationwideMode && p.key ? snapByKey.get(p.key) : undefined;
              const isSelected = p.key === selectedDistrict;
              const effLevel = card?.level ?? snap?.level;
              const fill = levelToFill(effLevel);
              const displayName =
                lang === "bn" && (card?.name_bn || snap?.name_bn || p.nameBn)
                  ? (card?.name_bn || snap?.name_bn || p.nameBn)!
                  : p.name;

              const clickable = Boolean(p.key && (card || snap));
              return (
                <path
                  key={`${nationwideMode ? "live" : "replay"}-${p.name}`}
                  d={p.d}
                  fill={fill}
                  fillOpacity={effLevel ? (isSelected ? 0.92 : card ? 0.78 : 0.62) : 0.85}
                  stroke={isSelected ? "var(--text-primary)" : "var(--map-stroke)"}
                  strokeWidth={isSelected ? 2 : 0.75}
                  className={clickable ? "cursor-pointer hover:opacity-95" : ""}
                  onClick={() => {
                    if (p.key && snap) {
                      onSelectDistrict(p.key, snap.lat, snap.lon, snap.name_en, snap.name_bn);
                    } else if (p.key && card) {
                      onSelectDistrict(p.key, card.lat, card.lon, card.name_en, card.name_bn);
                    }
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (!rect) return;
                    setHovered({
                      name: displayName,
                      card,
                      snap,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                />
              );
            })}
            {/* Draw selected district outline cleanly on top of neighbor borders */}
            {paths
              .filter((p) => p.key === selectedDistrict)
              .map((p) => (
                <path
                  key={`sel-${nationwideMode ? "live" : "replay"}-${p.name}`}
                  d={p.d}
                  fill="none"
                  stroke="var(--text-primary)"
                  strokeWidth={2.2}
                  className="pointer-events-none"
                />
              ))}
          </g>

          {showDem &&
            demGrid?.points.map((pt, idx) => {
              const card = byKey.get(pt.district);
              if (!card || card.probability < 0.25) return null;
              if (pt.vulnerability < 1.0 - card.probability * 1.05) return null;
              const [px, py] = project(pt.lon, pt.lat);
              const radius = 2.2 + pt.vulnerability * card.probability * 3.2;
              return (
                <circle
                  key={`dem-${pt.district}-${idx}`}
                  cx={px}
                  cy={py}
                  r={radius}
                  fill="var(--accent)"
                  fillOpacity={card.level === "High" ? 0.5 : 0.32}
                  className="pointer-events-none"
                />
              );
            })}

          {showUpstream &&
            districts.map((d) => {
              const [ux, uy] = project(d.upstream_lon, d.upstream_lat);
              const [dx, dy] = project(d.lon, d.lat);
              const mx = (ux + dx) / 2 + 10;
              const my = (uy + dy) / 2 - 12;
              const rain = d.telemetry.upstream_rain_24h;
              const active = rain >= 35 || d.level === "High";
              const r = Math.min(8, Math.max(3, 2.5 + rain / 28));
              return (
                <g key={`up-${d.district}`} className="pointer-events-none">
                  <path
                    d={`M ${ux.toFixed(1)} ${uy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={active ? 1.5 : 0.9}
                    strokeOpacity={active ? 0.78 : 0.32}
                    className="river-flow"
                  />
                  <circle
                    cx={ux}
                    cy={uy}
                    r={r}
                    fill="var(--accent)"
                    fillOpacity={0.22}
                    stroke="var(--accent)"
                    strokeOpacity={0.8}
                    strokeWidth={0.9}
                  />
                </g>
              );
            })}

          {showShelters &&
            shelters.map((s) => {
              const [sx, sy] = project(s.lon, s.lat);
              return (
                <g
                  key={s.id}
                  transform={`translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`}
                  className="cursor-pointer"
                  onClick={() => onSelectDistrict(s.district)}
                >
                  <polygon
                    points="0,-4.5 4,3.5 -4,3.5"
                    fill="var(--risk-low)"
                    stroke="var(--bg-card)"
                    strokeWidth={1}
                  />
                </g>
              );
            })}

          {showReports &&
            reports.map((rep) => {
              const [rx, ry] = project(rep.lon, rep.lat);
              const color =
                rep.status === "safe"
                  ? "var(--risk-low)"
                  : rep.status === "embankment_risk" || rep.status === "shelter_needed"
                  ? "var(--risk-high)"
                  : rep.status === "heavy_rain"
                  ? "var(--accent)"
                  : "var(--risk-medium)";
              return (
                <g
                  key={rep.id}
                  transform={`translate(${rx.toFixed(1)}, ${ry.toFixed(1)})`}
                  className="cursor-pointer"
                  onClick={() => onSelectDistrict(rep.district)}
                >
                  <circle r={3.5} fill={color} stroke="var(--bg-card)" strokeWidth={1.1} />
                </g>
              );
            })}

          {/* Major Anchor Labels (selected + key hubs so 64-district map stays readable) */}
          {districts.map((d) => {
            const [cx, cy] = project(d.lon, d.lat);
            const isSel = d.district === selectedDistrict;
            return (
              <g
                key={`lbl-${d.district}`}
                transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                className="pointer-events-none"
              >
                <circle
                  r={isSel ? 4 : 2.2}
                  fill={isSel ? "var(--accent)" : "var(--text-primary)"}
                  stroke="var(--bg-card)"
                  strokeWidth={1.1}
                />
                <text
                  y={-7}
                  textAnchor="middle"
                  className={lang === "bn" ? "font-bn" : "font-sans"}
                  style={{
                    fontSize: "9.5px",
                    fontWeight: isSel ? 600 : 400,
                    fill: "var(--map-label)",
                    paintOrder: "stroke",
                    stroke: "var(--map-label-stroke)",
                    strokeWidth: 2.5,
                    strokeLinejoin: "round",
                  }}
                >
                  {lang === "bn" ? d.name_bn : d.name_en}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Legend */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-4 px-3 py-2 rounded-lg surface-card text-[12px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--map-high)]" /> {t.riskHigh}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--map-medium)]" /> {t.riskMedium}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--map-low)]" /> {t.riskLow}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--accent)]" /> {t.upstreamDem}
          </span>
        </div>

        {/* Tooltip (works across all 64 districts!) */}
        {hovered && (hovered.card || hovered.snap) && (
          <div
            className="pointer-events-none absolute z-20 w-56 p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-sm text-[12px]"
            style={{
              left: Math.min(hovered.x + 14, 380),
              top: Math.max(hovered.y - 14, 12),
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--text-primary)]">{hovered.name}</span>
              <span className="num-tabular text-[var(--text-secondary)]">
                {fmt(Math.round(((hovered.card?.probability ?? hovered.snap?.probability) || 0) * 100))}%{" "}
                {lang === "bn"
                  ? LEVEL_BN[(hovered.card?.level ?? hovered.snap?.level) || "Low"]
                  : hovered.card?.level ?? hovered.snap?.level}
              </span>
            </div>
            <div className="mt-1.5 space-y-1 text-[var(--text-secondary)]">
              {hovered.snap && (
                <div className="flex justify-between">
                  <span>{lang === "bn" ? "তাপমাত্রা" : "Temp"}</span>
                  <span className="num-tabular text-[var(--text-primary)]">
                    {fmt(hovered.snap.temp_c, 1)}°C ·{" "}
                    {lang === "bn" ? hovered.snap.weather_bn : hovered.snap.weather_en}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>{t.dischargeLabel}</span>
                <span className="num-tabular text-[var(--text-primary)]">
                  {fmt(hovered.card?.telemetry.discharge_m3s ?? hovered.snap?.discharge_m3s ?? 0)} m³/s
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

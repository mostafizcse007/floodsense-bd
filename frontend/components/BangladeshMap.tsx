"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Box, CloudRain, Home, MapPin, Move, RotateCcw, RotateCw, Waves, ZoomIn, ZoomOut } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { LEVEL_BN } from "@/lib/i18n";
import { BD_DISTRICT_INDEX } from "@/lib/searchIndex";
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

const REGIONAL_ANCHOR_KEYS = [
  "dhaka",
  "chittagong",
  "sylhet",
  "sunamganj",
  "rajshahi",
  "khulna",
  "barisal",
  "rangpur",
  "mymensingh",
] as const;

const REGIONAL_ANCHOR_RANK = new Map<string, number>(
  REGIONAL_ANCHOR_KEYS.map((key, idx) => [key, idx])
);

const BD_INDEX_BY_KEY = new Map(BD_DISTRICT_INDEX.map((d) => [d.key, d]));

const DISPLAY_NAME_EN_OVERRIDE: Record<string, string> = {
  chittagong: "Chattogram",
  barisal: "Barishal",
  comilla: "Cumilla",
};

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tag: string;
}

interface PlacedLabel {
  key: string;
  text: string;
  tier: 1 | 2 | 3;
  cx: number;
  cy: number;
  dotR: number;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  fontSize: number;
  level?: string;
}

interface HoveredState {
  mode: boolean;
  key: string | null;
  name: string;
  card?: DistrictCard;
  snap?: Snapshot64District;
  x: number;
  y: number;
  containerW: number;
  containerH: number;
}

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

function riskColorVar(level?: string): string {
  if (level === "High") return "var(--risk-high)";
  if (level === "Medium") return "var(--risk-medium)";
  return "var(--risk-low)";
}

function estimateLabelWidth(text: string, fontSize: number, isBn: boolean): number {
  if (!isBn) {
    let units = 0;
    for (const ch of text) {
      if ("ilIftjr.,' ".includes(ch)) units += 0.36;
      else if ("mwMWQGOD".includes(ch)) units += 0.78;
      else units += 0.58;
    }
    return Math.max(28, units * fontSize);
  }
  const baseChars = text.replace(/[\u09BC\u09BE-\u09CD\u09D7]/g, "").length;
  const marks = text.length - baseChars;
  return Math.max(32, baseChars * fontSize * 0.74 + marks * fontSize * 0.22);
}

function boxesOverlap(a: Box, b: Box, margin: number): boolean {
  return !(
    a.x2 + margin < b.x1 ||
    a.x1 - margin > b.x2 ||
    a.y2 + margin < b.y1 ||
    a.y1 - margin > b.y2
  );
}

function resolveDisplayNameEn(key: string | null, fallback: string): string {
  if (key && DISPLAY_NAME_EN_OVERRIDE[key]) return DISPLAY_NAME_EN_OVERRIDE[key];
  return fallback;
}

function computePlacedLabels(
  selectedDistrict: string,
  lang: "bn" | "en",
  byKey: Map<string, DistrictCard>,
  snapByKey: Map<string, Snapshot64District>
): PlacedLabel[] {
  const isBn = lang === "bn";

  interface Candidate {
    key: string;
    text: string;
    tier: 1 | 2 | 3;
    priority: number;
    cx: number;
    cy: number;
    level?: string;
  }

  const candidates: Candidate[] = [];

  for (const entry of BD_DISTRICT_INDEX) {
    const key = entry.key;
    const card = byKey.get(key);
    const snap = snapByKey.get(key);
    const isSel = key === selectedDistrict;
    const anchorRank = REGIONAL_ANCHOR_RANK.get(key);
    const level = card?.level ?? snap?.level;

    let tier: 1 | 2 | 3;
    let priority: number;

    if (isSel) {
      tier = 1;
      priority = 1000;
    } else if (anchorRank !== undefined) {
      tier = 2;
      priority = 500 - anchorRank * 10;
    } else if (entry.is_primary_basin) {
      tier = 3;
      const riskBoost = level === "High" ? 120 : level === "Medium" ? 60 : 0;
      priority = 100 + riskBoost;
    } else {
      continue;
    }

    const lat = card?.lat ?? snap?.lat ?? entry.lat;
    const lon = card?.lon ?? snap?.lon ?? entry.lon;
    const [cx, cy] = project(lon, lat);
    const text = isBn
      ? card?.name_bn ?? snap?.name_bn ?? entry.name_bn
      : resolveDisplayNameEn(key, card?.name_en ?? snap?.name_en ?? entry.name_en);

    candidates.push({ key, text, tier, priority, cx, cy, level });
  }

  candidates.sort((a, b) => b.priority - a.priority || a.key.localeCompare(b.key));

  const occupied: Box[] = [];
  for (const c of candidates) {
    if (c.tier <= 2) {
      const r = c.tier === 1 ? 6 : 4;
      occupied.push({
        x1: c.cx - r,
        y1: c.cy - r,
        x2: c.cx + r,
        y2: c.cy + r,
        tag: `dot:${c.key}`,
      });
    }
  }

  const placed: PlacedLabel[] = [];

  for (const c of candidates) {
    const fontSize = c.tier === 1 ? 11 : c.tier === 2 ? 10 : 9.5;
    const padX = c.tier === 1 ? 14 : c.tier === 2 ? 10 : 4;
    const boxW = estimateLabelWidth(c.text, fontSize, isBn) + padX;
    const boxH = c.tier === 1 ? 20 : c.tier === 2 ? 17 : 13;
    const dotR = c.tier === 1 ? 5 : c.tier === 2 ? 2.8 : 2.1;
    const gap = 5;

    const offsets: Array<[number, number]> = [
      [0, -(dotR + gap + boxH / 2)],
      [0, +(dotR + gap + boxH / 2)],
      [+(dotR + gap + boxW / 2), 0],
      [-(dotR + gap + boxW / 2), 0],
    ];

    if (c.tier <= 2) {
      offsets.push(
        [+(dotR + gap + boxW / 2), -(dotR + boxH / 2)],
        [-(dotR + gap + boxW / 2), -(dotR + boxH / 2)],
        [+(dotR + gap + boxW / 2), +(dotR + boxH / 2)],
        [-(dotR + gap + boxW / 2), +(dotR + boxH / 2)]
      );
    }

    const margin = c.tier <= 2 ? 4 : 6;
    let chosenBox: Box | null = null;

    for (const [dx, dy] of offsets) {
      const bx = c.cx + dx;
      const by = c.cy + dy;
      const candidateBox: Box = {
        x1: bx - boxW / 2,
        y1: by - boxH / 2,
        x2: bx + boxW / 2,
        y2: by + boxH / 2,
        tag: c.key,
      };

      if (
        candidateBox.x1 < 10 ||
        candidateBox.x2 > SVG_W - 10 ||
        candidateBox.y1 < 14 ||
        candidateBox.y2 > SVG_H - 14
      ) {
        continue;
      }

      const collides = occupied.some(
        (existing) => existing.tag !== `dot:${c.key}` && boxesOverlap(candidateBox, existing, margin)
      );
      if (!collides) {
        chosenBox = candidateBox;
        break;
      }
    }

    if (!chosenBox && c.tier === 1) {
      const clampedX = Math.max(10 + boxW / 2, Math.min(c.cx, SVG_W - 10 - boxW / 2));
      const clampedY = Math.max(
        14 + boxH / 2,
        Math.min(c.cy - (dotR + gap + boxH / 2), SVG_H - 14 - boxH / 2)
      );
      chosenBox = {
        x1: clampedX - boxW / 2,
        y1: clampedY - boxH / 2,
        x2: clampedX + boxW / 2,
        y2: clampedY + boxH / 2,
        tag: c.key,
      };
    }

    if (chosenBox) {
      occupied.push(chosenBox);
      if (c.tier === 3) {
        occupied.push({
          x1: c.cx - dotR - 1,
          y1: c.cy - dotR - 1,
          x2: c.cx + dotR + 1,
          y2: c.cy + dotR + 1,
          tag: `dot:${c.key}`,
        });
      }
      placed.push({
        key: c.key,
        text: c.text,
        tier: c.tier,
        cx: c.cx,
        cy: c.cy,
        dotR,
        boxX: chosenBox.x1,
        boxY: chosenBox.y1,
        boxW,
        boxH,
        fontSize,
        level: c.level,
      });
    }
  }

  // Paint Tier 3 first, Tier 2 next, and Tier 1 (selected) on top
  return placed.reverse();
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
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<HoveredState | null>(null);
  const [tooltipSize, setTooltipSize] = useState({ w: 224, h: 96 });
  const [showUpstream, setShowUpstream] = useState(true);
  const [showDem, setShowDem] = useState(true);
  const [showShelters, setShowShelters] = useState(false);
  const [showReports, setShowReports] = useState(true);
  const [is3D, setIs3D] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotateZ, setRotateZ] = useState(0);
  const [tiltX, setTiltX] = useState(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragMode, setDragMode] = useState<"pan" | "orbit">("pan");
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origRotateZ: number;
    origTiltX: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const toggle3D = () => {
    setIs3D((prev) => {
      const next = !prev;
      if (next) {
        setTiltX(38);
        setRotateZ((rz) => (rz === 0 ? -8 : rz));
        setDragMode((m) => (zoom > 1.01 ? m : "orbit"));
      } else {
        setTiltX(0);
        setRotateZ(0);
        setDragMode("pan");
      }
      return next;
    });
  };

  const handleZoomStep = (delta: number) => {
    setZoom((prevZoom) => {
      const nextZoom = Math.max(0.75, Math.min(2.6, Math.round((prevZoom + delta) * 100) / 100));
      if (nextZoom === prevZoom) return prevZoom;

      // Keep pan centered toward the selected district (e.g. Sylhet) when zooming in from default pan
      if (nextZoom > 1.01 && prevZoom <= 1.01 && Math.abs(pan.x) < 2 && Math.abs(pan.y) < 2) {
        const focusItem = byKey.get(selectedDistrict) ?? snapByKey.get(selectedDistrict);
        const box = containerRef.current?.getBoundingClientRect();
        if (focusItem && box) {
          const [sx, sy] = project(focusItem.lon, focusItem.lat);
          const normDx = (SVG_W / 2 - sx) / SVG_W;
          const normDy = (SVG_H / 2 - sy) / SVG_H;
          const maxPan = 280 * nextZoom;
          setPan({
            x: Math.max(-maxPan, Math.min(maxPan, normDx * box.width * (nextZoom - 0.65))),
            y: Math.max(-maxPan, Math.min(maxPan, normDy * box.height * (nextZoom - 0.65))),
          });
        }
      } else if (nextZoom <= 1.01) {
        setPan({ x: 0, y: 0 });
      }
      if (nextZoom > 1.01) {
        setDragMode("pan");
      }
      return nextZoom;
    });
  };

  const resetCamera = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTiltX(is3D ? 38 : 0);
    setRotateZ(is3D ? -8 : 0);
    setDragMode(is3D ? "orbit" : "pan");
  };

  const isCameraModified =
    Math.abs(zoom - 1) > 0.01 ||
    Math.abs(pan.x) > 1 ||
    Math.abs(pan.y) > 1 ||
    (is3D ? Math.abs(tiltX - 38) > 1 || Math.abs(rotateZ + 8) > 1 : Math.abs(rotateZ) > 1);
  const [riskLayers, setRiskLayers] = useState<{ High: boolean; Medium: boolean; Low: boolean }>({
    High: true,
    Medium: true,
    Low: true,
  });

  const toggleRiskLayer = (lvl: "High" | "Medium" | "Low") => {
    setRiskLayers((prev) => ({ ...prev, [lvl]: !prev[lvl] }));
  };

  const activeHovered = hovered && hovered.mode === nationwideMode ? hovered : null;

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setTooltipSize((prev) =>
        Math.abs(prev.w - rect.width) > 1 || Math.abs(prev.h - rect.height) > 1
          ? { w: rect.width, h: rect.height }
          : prev
      );
    }
  }, [activeHovered?.key, activeHovered?.snap, activeHovered?.card, lang]);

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

  const placedLabels = useMemo(
    () => computePlacedLabels(selectedDistrict, lang, byKey, snapByKey),
    [selectedDistrict, lang, byKey, snapByKey]
  );

  const tooltipPos = useMemo(() => {
    if (!activeHovered) return null;
    const gap = 12;
    const edgePad = 8;
    const { w, h } = tooltipSize;
    const flipLeft = activeHovered.x + gap + w > activeHovered.containerW - edgePad;
    const rawLeft = flipLeft ? activeHovered.x - w - gap : activeHovered.x + gap;
    const left = Math.max(edgePad, Math.min(rawLeft, activeHovered.containerW - w - edgePad));

    const flipUp = activeHovered.y + gap + h > activeHovered.containerH - edgePad;
    const rawTop = flipUp ? activeHovered.y - h - gap : activeHovered.y - 12;
    const top = Math.max(edgePad, Math.min(rawTop, activeHovered.containerH - h - edgePad));

    return { left, top };
  }, [activeHovered, tooltipSize]);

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

  const upstreamLegendLabel =
    showUpstream && showDem
      ? t.upstreamDem
      : showUpstream
      ? t.upstreamBasins
      : t.elevationZones;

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
              type="button"
              aria-pressed={item.active}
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
          <button
            type="button"
            data-testid="map-3d-toggle"
            aria-pressed={is3D}
            onClick={toggle3D}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[12px] font-medium transition-colors ease-craft duration-150 ${
              is3D
                ? "bg-[var(--accent)]/15 border-[var(--accent)]/50 text-[var(--accent)]"
                : "bg-transparent border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <Box className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>{is3D ? "3D" : "2D"}</span>
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div
        ref={containerRef}
        onMouseLeave={() => {
          setHovered(null);
          if (!dragRef.current) setIsDragging(false);
        }}
        onPointerDown={(e) => {
          suppressClickRef.current = false;
          if ((e.target as HTMLElement).closest("[data-map-control]")) return;
          if (!is3D && zoom <= 1.01) return;
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            origRotateZ: rotateZ,
            origTiltX: tiltX,
            origPanX: pan.x,
            origPanY: pan.y,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const st = dragRef.current;
          if (!st) return;
          const dx = e.clientX - st.startX;
          const dy = e.clientY - st.startY;
          if (!st.moved) {
            if (Math.hypot(dx, dy) <= 6) return;
            st.moved = true;
            suppressClickRef.current = true;
            setIsDragging(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events without pointer capture
            }
          }
          const useOrbit = is3D && dragMode === "orbit" && !e.shiftKey;
          if (useOrbit) {
            setRotateZ(Math.max(-180, Math.min(180, st.origRotateZ + dx * 0.45)));
            setTiltX(Math.max(0, Math.min(60, st.origTiltX - dy * 0.35)));
          } else {
            const maxPan = 280 * zoom;
            setPan({
              x: Math.max(-maxPan, Math.min(maxPan, st.origPanX + dx)),
              y: Math.max(-maxPan, Math.min(maxPan, st.origPanY + dy)),
            });
          }
        }}
        onPointerUp={(e) => {
          if (dragRef.current?.moved) {
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // Ignore if not captured
            }
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 60);
          }
          dragRef.current = null;
          setIsDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setIsDragging(false);
          suppressClickRef.current = false;
        }}
        onClickCapture={(e) => {
          if (suppressClickRef.current && !(e.target as HTMLElement).closest("[data-map-control]")) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        style={{ perspective: "1100px" }}
        className={`relative bg-[var(--map-bg)] min-h-[460px] flex items-center justify-center overflow-hidden ${
          is3D || zoom > 1.01
            ? `touch-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`
            : ""
        }`}
      >
        <motion.div
          animate={{
            rotateX: is3D ? tiltX : 0,
            rotateZ,
            scale: is3D ? zoom * 0.94 : zoom,
            x: pan.x,
            y: (is3D ? -8 : 0) + pan.y,
          }}
          transition={
            isDragging
              ? { duration: 0 }
              : { type: "spring", stiffness: 220, damping: 24 }
          }
          style={{ transformStyle: "preserve-3d" }}
          className="w-full flex items-center justify-center"
        >
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-full max-h-[580px] select-none"
            onMouseLeave={() => setHovered(null)}
          >
          {/* Lat/Lon Graticule */}
          {[21, 22, 23, 24, 25, 26].map((lat) => {
            const [, y] = project(MIN_LON, lat);
            return (
              <g key={`lat-${lat}`}>
                <line
                  x1={0}
                  x2={SVG_W}
                  y1={y}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth={0.75}
                />
                {lat % 2 === 0 && (
                  <text
                    x={8}
                    y={y - 4}
                    className="font-mono pointer-events-none"
                    style={{ fontSize: "8px", fill: "var(--text-muted)", opacity: 0.55 }}
                  >
                    {lat}°N
                  </text>
                )}
              </g>
            );
          })}
          {[88, 89, 90, 91, 92].map((lon) => {
            const [x] = project(lon, MIN_LAT);
            return (
              <g key={`lon-${lon}`}>
                <line
                  y1={0}
                  y2={SVG_H}
                  x1={x}
                  x2={x}
                  stroke="var(--border-hairline)"
                  strokeWidth={0.75}
                />
                {lon % 2 === 1 && (
                  <text
                    x={x + 4}
                    y={12}
                    className="font-mono pointer-events-none"
                    style={{ fontSize: "8px", fill: "var(--text-muted)", opacity: 0.55 }}
                  >
                    {lon}°E
                  </text>
                )}
              </g>
            );
          })}

          {/* District Polygons */}
          <g data-mode={nationwideMode ? "live" : "replay"}>
            {paths.map((p) => {
              const card = p.key ? byKey.get(p.key) : undefined;
              const snap = nationwideMode && p.key ? snapByKey.get(p.key) : undefined;
              const isSelected = p.key === selectedDistrict;
              const isHovered = Boolean(p.key && activeHovered?.key === p.key);
              const effLevel = card?.level ?? snap?.level;
              const fill = levelToFill(effLevel);
              const displayName =
                lang === "bn" && (card?.name_bn || snap?.name_bn || p.nameBn)
                  ? (card?.name_bn || snap?.name_bn || p.nameBn)!
                  : resolveDisplayNameEn(p.key, p.name);

              const fallbackEntry = p.key ? BD_INDEX_BY_KEY.get(p.key) : undefined;
              const clickable = Boolean(p.key && (card || snap || fallbackEntry));
              const isLayerVisible =
                !effLevel ||
                (effLevel === "High"
                  ? riskLayers.High
                  : effLevel === "Medium"
                  ? riskLayers.Medium
                  : riskLayers.Low);
              const isElevated = (effLevel === "High" || effLevel === "Medium") && isLayerVisible;
              const baseOpacity = !isLayerVisible
                ? 0.12
                : effLevel
                ? isSelected
                  ? 0.94
                  : isHovered
                  ? 0.92
                  : card
                  ? 0.8
                  : 0.66
                : 0.85;

              return (
                <path
                  key={`${nationwideMode ? "live" : "replay"}-${p.name}`}
                  d={p.d}
                  fill={isLayerVisible ? fill : "var(--map-land)"}
                  fillOpacity={baseOpacity}
                  stroke={isSelected ? "var(--text-primary)" : "var(--map-stroke)"}
                  strokeWidth={isSelected ? 2 : 0.75}
                  style={{
                    transition:
                      "fill 450ms cubic-bezier(0.22, 1, 0.36, 1), fill-opacity 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
                    transformBox: "fill-box",
                    transformOrigin: "center",
                    transform: isHovered ? "scale(1.012)" : "scale(1)",
                  }}
                  className={`${clickable ? "cursor-pointer" : ""} ${
                    isElevated ? "district-risk-pulse" : ""
                  }`}
                  onClick={() => {
                    if (!p.key) return;
                    if (snap) {
                      onSelectDistrict(p.key, snap.lat, snap.lon, snap.name_en, snap.name_bn);
                    } else if (card) {
                      onSelectDistrict(p.key, card.lat, card.lon, card.name_en, card.name_bn);
                    } else if (fallbackEntry) {
                      onSelectDistrict(
                        p.key,
                        fallbackEntry.lat,
                        fallbackEntry.lon,
                        fallbackEntry.name_en,
                        fallbackEntry.name_bn
                      );
                    }
                  }}
                  onMouseMove={(e) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setHovered({
                      mode: nationwideMode,
                      key: p.key,
                      name: displayName,
                      card,
                      snap,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                      containerW: rect.width,
                      containerH: rect.height,
                    });
                  }}
                />
              );
            })}

            {/* Hovered polygon crisp highlight */}
            {activeHovered?.key &&
              activeHovered.key !== selectedDistrict &&
              paths
                .filter((p) => p.key === activeHovered.key)
                .map((p) => (
                  <path
                    key={`hover-${p.name}`}
                    d={p.d}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeOpacity={0.55}
                    strokeWidth={1.35}
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  />
                ))}

            {/* Selected district high-contrast haloed outline on top of neighbor borders */}
            {paths
              .filter((p) => p.key === selectedDistrict)
              .map((p) => (
                <g key={`sel-${nationwideMode ? "live" : "replay"}-${p.name}`} className="pointer-events-none">
                  <path
                    d={p.d}
                    fill="none"
                    stroke="var(--bg-card)"
                    strokeOpacity={0.85}
                    strokeWidth={4.2}
                    strokeLinejoin="round"
                  />
                  <path
                    d={p.d}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                </g>
              ))}
          </g>

          {/* Lowland Vulnerability Points */}
          {showDem &&
            demGrid?.points.map((pt, idx) => {
              const card = byKey.get(pt.district);
              const prob = card?.probability ?? 0;
              const isElevated = prob >= 0.25;
              if (isElevated) {
                if (pt.vulnerability < 1.0 - prob * 1.05) return null;
              } else if (pt.vulnerability < 0.55) {
                return null;
              }
              const [px, py] = project(pt.lon, pt.lat);
              const radius = isElevated
                ? 2.2 + pt.vulnerability * prob * 3.2
                : 2.0 + pt.vulnerability * 1.7;
              return (
                <circle
                  key={`dem-${pt.district}-${idx}`}
                  cx={px}
                  cy={py}
                  r={radius}
                  fill={isElevated ? "var(--accent)" : "#0284c7"}
                  fillOpacity={isElevated ? (card?.level === "High" ? 0.52 : 0.36) : 0.34}
                  stroke="var(--bg-card)"
                  strokeOpacity={0.45}
                  strokeWidth={0.5}
                  className="pointer-events-none"
                />
              );
            })}

          {/* Upstream Catchment Flow Arcs */}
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

          {/* Safe Shelters Layer */}
          <AnimatePresence>
            {showShelters && (
              <motion.g
                key="layer-shelters"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                {shelters.map((s) => {
                  const [sx, sy] = project(s.lon, s.lat);
                  return (
                    <g
                      key={s.id}
                      transform={`translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`}
                      className="cursor-pointer"
                      onClick={() => onSelectDistrict(s.district)}
                    >
                      <polygon
                        points="0,-4.8 4.4,3.6 -4.4,3.6"
                        fill="var(--risk-low)"
                        stroke="var(--bg-card)"
                        strokeWidth={1.2}
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}
              </motion.g>
            )}
          </AnimatePresence>

          {/* Field Reports Layer */}
          <AnimatePresence>
            {showReports && (
              <motion.g
                key="layer-reports"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                {reports.map((rep) => {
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
              </motion.g>
            )}
          </AnimatePresence>

          {/* 3D Glowing Risk Pillars (when 3D mode is active) */}
          {is3D && (
            <g className="pointer-events-none" data-testid="map-3d-pillars">
              {(snapshot64.length > 0 ? snapshot64 : districts).map((item) => {
                const prob = item.probability ?? 0;
                if (prob < 0.12) return null;
                const key = "district" in item ? item.district : "";
                const [px, py] = project(item.lon, item.lat);
                const height = Math.max(12, Math.round(prob * 78));
                const color =
                  item.level === "High"
                    ? "var(--risk-high)"
                    : item.level === "Medium"
                    ? "var(--risk-medium)"
                    : "var(--accent)";
                return (
                  <g key={`pillar-${key}`}>
                    <ellipse
                      cx={px}
                      cy={py}
                      rx={5.5}
                      ry={2.8}
                      fill={color}
                      fillOpacity={0.28}
                    />
                    <motion.line
                      x1={px}
                      y1={py}
                      x2={px}
                      initial={{ y2: py }}
                      animate={{ y2: py - height }}
                      transition={{ type: "spring", stiffness: 220, damping: 22 }}
                      stroke={color}
                      strokeWidth={4}
                      strokeLinecap="round"
                      strokeOpacity={0.85}
                    />
                    <motion.circle
                      cx={px}
                      initial={{ cy: py }}
                      animate={{ cy: py - height }}
                      transition={{ type: "spring", stiffness: 220, damping: 22 }}
                      r={3.2}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.6}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Collision-Free Priority Labels (Selected Pill + Regional Anchors + Basin Hubs) */}
          <g className="pointer-events-none" data-testid="map-labels">
            {placedLabels.map((lbl) => {
              const centerX = lbl.boxX + lbl.boxW / 2;
              const centerY = lbl.boxY + lbl.boxH / 2;

              if (lbl.tier === 1) {
                return (
                  <g key={`lbl-${lbl.key}`} data-label-tier="selected">
                    <circle
                      cx={lbl.cx}
                      cy={lbl.cy}
                      r={lbl.dotR + 3}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={1.5}
                      className="radar-ring"
                    />
                    <circle
                      cx={lbl.cx}
                      cy={lbl.cy}
                      r={lbl.dotR + 1.5}
                      fill="var(--bg-card)"
                      stroke="var(--text-primary)"
                      strokeWidth={1.3}
                    />
                    <circle cx={lbl.cx} cy={lbl.cy} r={2.8} fill="var(--accent)" />
                    <rect
                      x={lbl.boxX}
                      y={lbl.boxY}
                      width={lbl.boxW}
                      height={lbl.boxH}
                      rx={5}
                      ry={5}
                      fill="var(--btn-primary-bg)"
                      stroke="var(--bg-card)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={centerX}
                      y={centerY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={lang === "bn" ? "font-bn" : "font-sans"}
                      style={{
                        fontSize: `${lbl.fontSize}px`,
                        fontWeight: 600,
                        fill: "var(--btn-primary-fg)",
                      }}
                    >
                      {lbl.text}
                    </text>
                  </g>
                );
              }

              if (lbl.tier === 2) {
                return (
                  <g key={`lbl-${lbl.key}`} data-label-tier="anchor">
                    <circle
                      cx={lbl.cx}
                      cy={lbl.cy}
                      r={lbl.dotR}
                      fill="var(--text-primary)"
                      stroke="var(--bg-card)"
                      strokeWidth={1.1}
                    />
                    <rect
                      x={lbl.boxX}
                      y={lbl.boxY}
                      width={lbl.boxW}
                      height={lbl.boxH}
                      rx={4}
                      ry={4}
                      fill="var(--bg-card)"
                      fillOpacity={0.9}
                      stroke="var(--border-strong)"
                      strokeWidth={0.85}
                    />
                    <text
                      x={centerX}
                      y={centerY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={lang === "bn" ? "font-bn" : "font-sans"}
                      style={{
                        fontSize: `${lbl.fontSize}px`,
                        fontWeight: 500,
                        fill: "var(--text-primary)",
                      }}
                    >
                      {lbl.text}
                    </text>
                  </g>
                );
              }

              return (
                <g key={`lbl-${lbl.key}`} data-label-tier="basin">
                  <circle
                    cx={lbl.cx}
                    cy={lbl.cy}
                    r={lbl.dotR}
                    fill="var(--text-secondary)"
                    stroke="var(--bg-card)"
                    strokeWidth={0.9}
                  />
                  <text
                    x={centerX}
                    y={centerY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className={lang === "bn" ? "font-bn" : "font-sans"}
                    style={{
                      fontSize: `${lbl.fontSize}px`,
                      fontWeight: 500,
                      fill: "var(--map-label)",
                      paintOrder: "stroke",
                      stroke: "var(--map-label-stroke)",
                      strokeWidth: 2.8,
                      strokeLinejoin: "round",
                    }}
                  >
                    {lbl.text}
                  </text>
                </g>
              );
            })}
          </g>
          </svg>
        </motion.div>

        {/* Container-Aware Floating Tooltip */}
        <AnimatePresence>
          {activeHovered && (activeHovered.card || activeHovered.snap) && tooltipPos && (
            <motion.div
              ref={tooltipRef}
              key={activeHovered.key || activeHovered.name}
              data-testid="map-tooltip"
              initial={{ opacity: 0, scale: 0.94, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 2 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-20 w-56 p-3 rounded-xl bg-[var(--bg-card)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-[0_12px_32px_rgba(0,0,0,0.22)] text-[12px]"
              style={{
                left: tooltipPos.left,
                top: tooltipPos.top,
              }}
            >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--text-primary)] truncate">{activeHovered.name}</span>
              <span className="inline-flex items-center gap-1.5 shrink-0 num-tabular text-[var(--text-secondary)]">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: riskColorVar(activeHovered.card?.level ?? activeHovered.snap?.level) }}
                />
                {fmt(Math.round(((activeHovered.card?.probability ?? activeHovered.snap?.probability) || 0) * 100))}%{" "}
                {lang === "bn"
                  ? LEVEL_BN[(activeHovered.card?.level ?? activeHovered.snap?.level) || "Low"]
                  : activeHovered.card?.level ?? activeHovered.snap?.level}
              </span>
            </div>
            <div className="mt-1.5 space-y-1 text-[var(--text-secondary)]">
              {activeHovered.snap && (
                <div className="flex justify-between gap-2">
                  <span>{lang === "bn" ? "তাপমাত্রা" : "Temp"}</span>
                  <span className="num-tabular text-[var(--text-primary)] truncate">
                    {fmt(activeHovered.snap.temp_c, 1)}°C ·{" "}
                    {lang === "bn" ? activeHovered.snap.weather_bn : activeHovered.snap.weather_en}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span>{t.dischargeLabel}</span>
                <span className="num-tabular text-[var(--text-primary)]">
                  {fmt(activeHovered.card?.telemetry.discharge_m3s ?? activeHovered.snap?.discharge_m3s ?? 0)} m³/s
                </span>
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Zoom, Rotate, Pan & Fixed-Position Reset Controls */}
        <div
          data-map-control="true"
          data-testid="map-camera-controls"
          className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 sm:gap-1 rounded-xl bg-[var(--bg-card)]/92 backdrop-blur-md border border-[var(--border-hairline)] shadow-md p-1"
        >
          <button
            type="button"
            data-testid="map-zoom-in"
            aria-label={lang === "bn" ? "জুম ইন" : "Zoom in"}
            title={lang === "bn" ? "জুম ইন" : "Zoom in"}
            onClick={() => handleZoomStep(0.25)}
            disabled={zoom >= 2.6}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 active:scale-95 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <span className="px-1 text-[11px] font-medium num-tabular text-[var(--text-secondary)] select-none min-w-[3.8ch] text-center">
            {fmt(Math.round(zoom * 100))}%
          </span>
          <button
            type="button"
            data-testid="map-zoom-out"
            aria-label={lang === "bn" ? "জুম আউট" : "Zoom out"}
            title={lang === "bn" ? "জুম আউট" : "Zoom out"}
            onClick={() => handleZoomStep(-0.25)}
            disabled={zoom <= 0.75}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 active:scale-95 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <span className="w-px h-4 bg-[var(--border-hairline)] mx-0.5" aria-hidden="true" />
          <button
            type="button"
            data-testid="map-rotate-left"
            aria-label={lang === "bn" ? "বামে ঘোরান" : "Rotate left"}
            title={lang === "bn" ? "বামে ঘোরান" : "Rotate left"}
            onClick={() => setRotateZ((r) => Math.max(-180, r - 22.5))}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] active:scale-95 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            data-testid="map-rotate-right"
            aria-label={lang === "bn" ? "ডানে ঘোরান" : "Rotate right"}
            title={lang === "bn" ? "ডানে ঘোরান" : "Rotate right"}
            onClick={() => setRotateZ((r) => Math.min(180, r + 22.5))}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-raised)] active:scale-95 transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          {is3D && (
            <button
              type="button"
              data-testid="map-drag-mode"
              aria-pressed={dragMode === "pan"}
              aria-label={lang === "bn" ? "টেনে সরান / ঘোরান" : "Toggle drag pan or orbit"}
              title={
                dragMode === "pan"
                  ? lang === "bn"
                    ? "টেনে সরান (Pan)"
                    : "Drag to pan"
                  : lang === "bn"
                  ? "টেনে ঘোরান (Orbit)"
                  : "Drag to orbit 3D"
              }
              onClick={() => setDragMode((m) => (m === "pan" ? "orbit" : "pan"))}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                dragMode === "pan"
                  ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <Move className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
          <span className="w-px h-4 bg-[var(--border-hairline)] mx-0.5" aria-hidden="true" />
          <button
            type="button"
            data-testid="map-camera-reset"
            aria-label={lang === "bn" ? "মানচিত্র রিসেট" : "Reset map view"}
            title={lang === "bn" ? "মানচিত্র রিসেট" : "Reset map view"}
            onClick={resetCamera}
            disabled={!isCameraModified}
            className="h-8 px-2 rounded-lg text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent)]/12 disabled:text-[var(--text-muted)] disabled:opacity-40 active:scale-95 transition-colors cursor-pointer disabled:cursor-default"
          >
            {lang === "bn" ? "রিসেট" : "Reset"}
          </button>
        </div>
      </div>

      {/* Interactive Legend Footer */}
      <div
        data-testid="map-legend"
        className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-card)] text-[12px] text-[var(--text-secondary)]"
      >
        <button
          type="button"
          onClick={() => toggleRiskLayer("High")}
          aria-pressed={riskLayers.High}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            riskLayers.High
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--map-high)]" /> {t.riskHigh}
        </button>
        <button
          type="button"
          onClick={() => toggleRiskLayer("Medium")}
          aria-pressed={riskLayers.Medium}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            riskLayers.Medium
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--map-medium)]" /> {t.riskMedium}
        </button>
        <button
          type="button"
          onClick={() => toggleRiskLayer("Low")}
          aria-pressed={riskLayers.Low}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            riskLayers.Low
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--map-low)]" /> {t.riskLow}
        </button>
        <button
          type="button"
          onClick={() => setShowUpstream((v) => !v)}
          aria-pressed={showUpstream}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            showUpstream || showDem
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" /> {upstreamLegendLabel}
        </button>
        <button
          type="button"
          data-testid="legend-shelters"
          onClick={() => setShowShelters((v) => !v)}
          aria-pressed={showShelters}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            showShelters
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <svg width="11" height="11" viewBox="-5.5 -5.5 11 11" aria-hidden="true">
            <polygon
              points="0,-4.5 4.2,3.5 -4.2,3.5"
              fill="var(--risk-low)"
              stroke="var(--bg-card)"
              strokeWidth="0.9"
            />
          </svg>
          {t.safeShelters}
        </button>
        <button
          type="button"
          data-testid="legend-reports"
          onClick={() => setShowReports((v) => !v)}
          aria-pressed={showReports}
          className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md border transition-all active:scale-95 ${
            showReports
              ? "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              : "bg-transparent border-[var(--border-hairline)]/60 text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 hover:text-[var(--text-primary)]"
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--risk-medium)] border border-[var(--bg-card)]" />
          {t.fieldReportsLegend}
        </button>
      </div>
    </div>
  );
}

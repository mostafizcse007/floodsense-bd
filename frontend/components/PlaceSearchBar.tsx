"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Loader2, MapPin, Search } from "lucide-react";
import { MagneticButton } from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import { searchBdPlaces } from "@/lib/api";
import { normalizeSearchQuery, searchLocalDistricts } from "@/lib/searchIndex";
import type { PlaceSearchResult, Snapshot64District } from "@/lib/types";

interface PlaceSearchBarProps {
  activeLabel: string;
  snapshot64?: Snapshot64District[];
  onSelectPlace: (place: {
    lat: number;
    lon: number;
    name_en: string;
    name_bn: string;
    district_key: string;
  }) => void;
  onDetectGps: () => void;
  detectingGps: boolean;
}

export default function PlaceSearchBar({
  activeLabel,
  snapshot64 = [],
  onSelectPlace,
  onDetectGps,
  detectingGps,
}: PlaceSearchBarProps) {
  const { lang, t } = usePrefs();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reqSeqRef = useRef(0);

  const normalizedQuery = useMemo(() => normalizeSearchQuery(query), [query]);

  const localResults = useMemo(
    () => searchLocalDistricts(query, snapshot64, 10),
    [query, snapshot64]
  );

  const results = useMemo(() => {
    if (!normalizedQuery || remoteResults.length === 0) {
      return localResults;
    }
    const merged: PlaceSearchResult[] = [...localResults];
    const seen = new Set(
      localResults.map((r) => `${r.name.toLowerCase()}|${r.lat.toFixed(2)}|${r.lon.toFixed(2)}`)
    );
    const seenDistrictIds = new Set(
      localResults.filter((r) => r.source === "district").map((r) => r.id)
    );
    for (const item of remoteResults) {
      const sig = `${item.name.toLowerCase()}|${item.lat.toFixed(2)}|${item.lon.toFixed(2)}`;
      if (seen.has(sig) || (item.source === "district" && seenDistrictIds.has(item.id))) {
        continue;
      }
      seen.add(sig);
      merged.push(item);
    }
    return merged.slice(0, 10);
  }, [localResults, remoteResults, normalizedQuery]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHighlightIdx(-1);
      }
    }
    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setHighlightIdx(-1);
        inputRef.current?.blur();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleDocKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleDocKeyDown, true);
    };
  }, []);

  useEffect(() => {
    if (!open || normalizedQuery.length < 2) {
      reqSeqRef.current += 1;
      setRemoteResults([]);
      setSearching(false);
      return;
    }

    const seq = ++reqSeqRef.current;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchBdPlaces(query.trim());
        if (seq === reqSeqRef.current) {
          setRemoteResults(res.results);
        }
      } catch {
        if (seq === reqSeqRef.current) {
          setRemoteResults([]);
        }
      } finally {
        if (seq === reqSeqRef.current) {
          setSearching(false);
        }
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query, normalizedQuery, open]);

  useEffect(() => {
    if (highlightIdx >= 0 && highlightIdx < itemRefs.current.length) {
      itemRefs.current[highlightIdx]?.scrollIntoView({ block: "nearest" });
    }
  }, [highlightIdx]);

  function commitSelection(item: PlaceSearchResult) {
    onSelectPlace({
      lat: item.lat,
      lon: item.lon,
      name_en: item.name,
      name_bn: item.name_bn,
      district_key: item.district_key,
    });
    setQuery("");
    setRemoteResults([]);
    setHighlightIdx(-1);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setHighlightIdx(-1);
      inputRef.current?.blur();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightIdx(results.length > 0 ? 0 : -1);
        return;
      }
      if (results.length > 0) {
        setHighlightIdx((prev) => (prev + 1) % results.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightIdx(results.length > 0 ? results.length - 1 : -1);
        return;
      }
      if (results.length > 0) {
        setHighlightIdx((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === "Enter" && open && results.length > 0) {
      e.preventDefault();
      const chosen = results[highlightIdx >= 0 && highlightIdx < results.length ? highlightIdx : 0];
      if (chosen) {
        commitSelection(chosen);
      }
    }
  }

  const activeDescendantId =
    open && highlightIdx >= 0 && results[highlightIdx]
      ? `place-opt-${results[highlightIdx].id}`
      : undefined;

  return (
    <div ref={wrapRef} className="relative flex items-center gap-2">
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none"
          strokeWidth={1.5}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="place-search-listbox"
          aria-activedescendant={activeDescendantId}
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            query
              ? ""
              : lang === "bn"
              ? `${activeLabel} · এলাকা খুঁজুন`
              : `${activeLabel} · Search place`
          }
          aria-label={t.searchPlaceholder}
          className="h-9 w-56 sm:w-72 pl-9 pr-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25 transition-all"
        />
        {searching && (
          <Loader2
            className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)] absolute right-2.5"
            strokeWidth={1.5}
          />
        )}
      </div>

      <MagneticButton
        type="button"
        onClick={onDetectGps}
        disabled={detectingGps}
        aria-label={detectingGps ? t.detecting : t.detectMyPlace}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/45 hover:shadow-[0_0_16px_rgba(56,189,248,0.2)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap"
      >
        {detectingGps ? (
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" strokeWidth={1.5} />
        ) : (
          <LocateFixed className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
        )}
        <span className="hidden sm:inline">
          {detectingGps ? t.detecting : t.detectMyPlace}
        </span>
      </MagneticButton>

      {open && (
        <div
          id="place-search-listbox"
          role="listbox"
          className="absolute left-0 top-11 z-50 w-72 sm:w-80 rounded-xl surface-card shadow-lg overflow-hidden"
        >
          {!normalizedQuery && results.length > 0 && (
            <div className="px-3.5 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-page)] text-[11px] font-medium text-[var(--text-muted)]">
              {lang === "bn"
                ? "দ্রুত নির্বাচন · ঝুঁকিপূর্ণ ও প্রধান জেলা"
                : "Quick select · High-risk & key districts"}
            </div>
          )}
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-hairline)]">
            {results.length === 0 ? (
              <div className="p-3 text-[12px] text-[var(--text-muted)]">
                {searching ? "..." : lang === "bn" ? "কোনো এলাকা পাওয়া যায়নি" : "No matching place"}
              </div>
            ) : (
              results.map((item, idx) => {
                const isHighlighted = idx === highlightIdx;
                const riskDot =
                  item.level === "High"
                    ? "bg-[var(--risk-high)]"
                    : item.level === "Medium"
                    ? "bg-[var(--risk-medium)]"
                    : item.level === "Low"
                    ? "bg-[var(--risk-low)]"
                    : null;
                return (
                  <button
                    key={item.id}
                    id={`place-opt-${item.id}`}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isHighlighted}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => commitSelection(item)}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isHighlighted ? "bg-[var(--bg-raised)]" : "hover:bg-[var(--bg-raised)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MapPin
                        className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                        strokeWidth={1.5}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {lang === "bn" ? item.name_bn : item.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {lang === "bn" ? item.subtitle_bn || item.subtitle : item.subtitle}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                      {riskDot && <span className={`w-1.5 h-1.5 rounded-full ${riskDot}`} />}
                      {item.source === "district" ? (lang === "bn" ? "জেলা" : "District") : "BD"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

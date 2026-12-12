"use client";

import React, { useEffect, useRef, useState } from "react";
import { LocateFixed, Loader2, MapPin, Search } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { searchBdPlaces } from "@/lib/api";
import type { PlaceSearchResult } from "@/lib/types";

interface PlaceSearchBarProps {
  activeLabel: string;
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
  onSelectPlace,
  onDetectGps,
  detectingGps,
}: PlaceSearchBarProps) {
  const { lang, t } = usePrefs();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchBdPlaces(query);
        setResults(res.results);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open]);

  return (
    <div ref={wrapRef} className="relative flex items-center gap-2">
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none"
          strokeWidth={1.5}
        />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={
            query
              ? ""
              : lang === "bn"
              ? `${activeLabel} · এলাকা খুঁজুন`
              : `${activeLabel} · Search place`
          }
          aria-label={t.searchPlaceholder}
          className="h-9 w-56 sm:w-72 pl-9 pr-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        {searching && (
          <Loader2
            className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)] absolute right-2.5"
            strokeWidth={1.5}
          />
        )}
      </div>

      <button
        type="button"
        onClick={onDetectGps}
        disabled={detectingGps}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
      >
        {detectingGps ? (
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" strokeWidth={1.5} />
        ) : (
          <LocateFixed className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
        )}
        <span className="hidden sm:inline">
          {detectingGps ? t.detecting : t.detectMyPlace}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-11 z-50 w-72 sm:w-80 rounded-xl surface-card shadow-lg overflow-hidden">
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-hairline)]">
            {results.length === 0 ? (
              <div className="p-3 text-[12px] text-[var(--text-muted)]">
                {searching ? "..." : lang === "bn" ? "কোনো এলাকা পাওয়া যায়নি" : "No matching place"}
              </div>
            ) : (
              results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectPlace({
                      lat: item.lat,
                      lon: item.lon,
                      name_en: item.name,
                      name_bn: item.name_bn,
                      district_key: item.district_key,
                    });
                    setQuery("");
                    setOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-raised)] transition-colors"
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
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {item.source === "district" ? (lang === "bn" ? "জেলা" : "District") : "BD"}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

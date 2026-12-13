import React from "react";
import DashboardClient from "@/components/DashboardClient";
import type {
  CommunityReport,
  ForecastPayload,
  LocationPackage,
  Shelter,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface CachedDashboardEntry {
  pkg: LocationPackage | null;
  livePayload: ForecastPayload | null;
  shelters: Shelter[];
  reports: CommunityReport[];
  fetchedAt: number;
}

const globalCache = globalThis as unknown as {
  __floodsenseSsrCache?: CachedDashboardEntry;
};

const SSR_TTL_MS = 120_000;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchInitialDashboardData(): Promise<CachedDashboardEntry> {
  const now = Date.now();
  const cached = globalCache.__floodsenseSsrCache;
  if (cached && cached.pkg && now - cached.fetchedAt < SSR_TTL_MS) {
    return cached;
  }

  const apiBase =
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://127.0.0.1:8000");

  const [pkg, livePayload, shelters, reportsPayload] = await Promise.all([
    fetchJsonWithTimeout<LocationPackage>(
      `${apiBase}/api/bd/location?lat=23.8103&lon=90.4125&name_en=Dhaka&name_bn=${encodeURIComponent("ঢাকা")}`,
      6500
    ),
    fetchJsonWithTimeout<ForecastPayload>(`${apiBase}/api/forecast/live?force_refresh=false`, 4500),
    fetchJsonWithTimeout<Shelter[]>(`${apiBase}/api/shelters`, 3000),
    fetchJsonWithTimeout<{ reports: CommunityReport[] }>(`${apiBase}/api/reports`, 3000),
  ]);

  const next: CachedDashboardEntry = {
    pkg: pkg ?? cached?.pkg ?? null,
    livePayload: livePayload ?? cached?.livePayload ?? null,
    shelters: shelters ?? cached?.shelters ?? [],
    reports: reportsPayload?.reports ?? cached?.reports ?? [],
    fetchedAt: pkg ? now : (cached?.fetchedAt ?? now),
  };
  if (next.pkg) {
    globalCache.__floodsenseSsrCache = next;
  }
  return next;
}

export default async function Page() {
  const initial = await fetchInitialDashboardData();
  return (
    <DashboardClient
      initialLocationPkg={initial.pkg}
      initialLivePayload={initial.livePayload}
      initialShelters={initial.shelters}
      initialReports={initial.reports}
      initialServerTs={initial.pkg ? initial.fetchedAt : null}
    />
  );
}

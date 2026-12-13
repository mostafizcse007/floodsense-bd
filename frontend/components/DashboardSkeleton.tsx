"use client";

import React from "react";

function ShimmerBlock({ className }: { className: string }) {
  return <div className={`skeleton-shimmer ${className}`} aria-hidden="true" />;
}

export default function DashboardSkeleton() {
  return (
    <div
      data-testid="dashboard-skeleton"
      aria-busy="true"
      aria-label="Loading forecast"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Left Column: Hero + Action Cards + Condition Tiles + Telegram */}
      <div className="lg:col-span-7 space-y-4">
        {/* Hero Card Skeleton (Tier 1) */}
        <div className="rounded-2xl surface-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShimmerBlock className="w-2.5 h-2.5 rounded-full" />
              <ShimmerBlock className="h-5 w-32 rounded-md" />
              <ShimmerBlock className="h-4 w-44 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <ShimmerBlock className="h-7 w-24 rounded-[6px]" />
              <ShimmerBlock className="h-8 w-28 rounded-lg" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <ShimmerBlock className="h-16 w-24 rounded-xl" />
              <div className="space-y-2">
                <ShimmerBlock className="h-5 w-36 rounded-md" />
                <ShimmerBlock className="h-3.5 w-48 rounded-md" />
                <ShimmerBlock className="h-3 w-32 rounded-md" />
              </div>
            </div>
            <ShimmerBlock className="w-[116px] h-[116px] rounded-full shrink-0" />
          </div>

          <ShimmerBlock className="h-14 w-full rounded-xl" />
        </div>

        {/* Tier 2 Forecast Strip Skeleton */}
        <div className="rounded-2xl surface-card p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <ShimmerBlock className="h-8 w-44 rounded-lg" />
            <ShimmerBlock className="h-4 w-24 rounded-md" />
          </div>
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 7 }).map((_, idx) => (
              <ShimmerBlock
                key={`hr-sk-${idx}`}
                className="min-w-[76px] h-[106px] rounded-xl shrink-0"
              />
            ))}
          </div>
        </div>

        {/* 3 Farmer Action Cards Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={`act-sk-${idx}`} className="rounded-xl surface-card p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <ShimmerBlock className="w-7 h-7 rounded-lg" />
                <ShimmerBlock className="h-4 w-32 rounded-md" />
              </div>
              <div className="space-y-2">
                <ShimmerBlock className="h-3.5 w-full rounded-md" />
                <ShimmerBlock className="h-3.5 w-5/6 rounded-md" />
              </div>
            </div>
          ))}
        </div>

        {/* 2 Secondary Hydrology Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={`hydro-sk-${idx}`} className="rounded-xl surface-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <ShimmerBlock className="h-3.5 w-28 rounded-md" />
                <ShimmerBlock className="w-7 h-7 rounded-lg" />
              </div>
              <ShimmerBlock className="h-6 w-24 rounded-md" />
              <ShimmerBlock className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>

        {/* Tier 3 Compact Supporting Metrics Strip Skeleton */}
        <div className="rounded-xl border border-[var(--border-hairline)] px-4 py-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={`t3-sk-${idx}`} className="flex items-center gap-2.5">
                <ShimmerBlock className="w-6 h-6 rounded-md" />
                <div className="space-y-1.5">
                  <ShimmerBlock className="h-2.5 w-12 rounded" />
                  <ShimmerBlock className="h-3.5 w-14 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Telegram Card Skeleton */}
        <div className="rounded-2xl surface-card p-5 space-y-3">
          <ShimmerBlock className="h-4 w-48 rounded-md" />
          <div className="flex gap-2">
            <ShimmerBlock className="h-9 flex-1 rounded-lg" />
            <ShimmerBlock className="h-9 w-32 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Right Column: Map Card + Hydrograph + Reports */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl surface-card overflow-hidden">
          <div className="px-5 py-3 border-b border-[var(--border-hairline)] space-y-2.5">
            <ShimmerBlock className="h-4 w-40 rounded-md" />
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <ShimmerBlock key={`tgl-sk-${idx}`} className="h-8 w-24 rounded-lg" />
              ))}
            </div>
          </div>
          <div className="bg-[var(--map-bg)] min-h-[460px] flex items-center justify-center p-8">
            <ShimmerBlock className="w-64 h-[380px] rounded-3xl" />
          </div>
          <div className="px-5 py-2.5 border-t border-[var(--border-hairline)] flex gap-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <ShimmerBlock key={`leg-sk-${idx}`} className="h-3.5 w-16 rounded-md" />
            ))}
          </div>
        </div>

        <div className="rounded-2xl surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <ShimmerBlock className="h-4 w-44 rounded-md" />
            <ShimmerBlock className="h-4 w-20 rounded-md" />
          </div>
          <ShimmerBlock className="h-52 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

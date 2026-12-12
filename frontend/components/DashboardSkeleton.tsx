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
        {/* Hero Card Skeleton */}
        <div className="rounded-2xl surface-card p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShimmerBlock className="w-2.5 h-2.5 rounded-full" />
              <ShimmerBlock className="h-5 w-28 rounded-md" />
              <ShimmerBlock className="h-4 w-44 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <ShimmerBlock className="h-7 w-24 rounded-[6px]" />
              <ShimmerBlock className="h-8 w-28 rounded-lg" />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline gap-4">
              <ShimmerBlock className="h-12 w-20 rounded-xl" />
              <div className="space-y-2">
                <ShimmerBlock className="h-4 w-32 rounded-md" />
                <ShimmerBlock className="h-3.5 w-48 rounded-md" />
              </div>
            </div>
            <ShimmerBlock className="h-4 w-3/4 rounded-md" />
          </div>

          <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between">
              <ShimmerBlock className="h-8 w-52 rounded-lg" />
              <ShimmerBlock className="h-4 w-24 rounded-md" />
            </div>
            <div className="flex gap-2 overflow-hidden">
              {Array.from({ length: 7 }).map((_, idx) => (
                <ShimmerBlock
                  key={`hr-sk-${idx}`}
                  className="min-w-[74px] h-[106px] rounded-xl shrink-0"
                />
              ))}
            </div>
          </div>
        </div>

        {/* 3 Farmer Action Cards Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={`act-sk-${idx}`} className="rounded-xl surface-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <ShimmerBlock className="h-4 w-32 rounded-md" />
                <ShimmerBlock className="h-4 w-12 rounded-md" />
              </div>
              <div className="space-y-2">
                <ShimmerBlock className="h-3.5 w-full rounded-md" />
                <ShimmerBlock className="h-3.5 w-5/6 rounded-md" />
                <ShimmerBlock className="h-3.5 w-2/3 rounded-md" />
              </div>
            </div>
          ))}
        </div>

        {/* 6 Condition Tiles Skeleton */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={`cond-sk-${idx}`} className="rounded-xl surface-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <ShimmerBlock className="h-3.5 w-24 rounded-md" />
                <ShimmerBlock className="h-4 w-4 rounded-md" />
              </div>
              <ShimmerBlock className="h-6 w-20 rounded-md" />
              <ShimmerBlock className="h-3 w-32 rounded-md" />
            </div>
          ))}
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

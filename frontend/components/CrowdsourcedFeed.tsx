"use client";

import React, { useState } from "react";
import { BadgeCheck, Plus, ThumbsUp } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { createReport, upvoteReport } from "@/lib/api";
import { STATUS_BN } from "@/lib/i18n";
import type { CommunityReport, DistrictCard, ReportStatus } from "@/lib/types";

interface CrowdsourcedFeedProps {
  reports: CommunityReport[];
  districts: DistrictCard[];
  selectedDistrict: string;
  selectedLabel?: string;
  onRefreshReports: () => Promise<void>;
}

const STATUS_META: Record<ReportStatus, { label: string; dot: string; needsDepth: boolean }> = {
  dense_fog: { label: "Dense fog", dot: "bg-[var(--risk-medium)]", needsDepth: false },
  crop_stress: { label: "Crop / cold stress", dot: "bg-[var(--risk-medium)]", needsDepth: false },
  heavy_rain: { label: "Heavy rain", dot: "bg-[var(--accent)]", needsDepth: false },
  water_rising: { label: "Water rising", dot: "bg-[var(--risk-medium)]", needsDepth: true },
  road_blocked: { label: "Road submerged", dot: "bg-[var(--risk-medium)]", needsDepth: true },
  embankment_risk: { label: "Embankment risk", dot: "bg-[var(--risk-high)]", needsDepth: true },
  shelter_needed: { label: "Boat evacuation", dot: "bg-[var(--risk-high)]", needsDepth: true },
  safe: { label: "Normal / passable", dot: "bg-[var(--risk-low)]", needsDepth: false },
};

export default function CrowdsourcedFeed({
  reports,
  districts,
  selectedDistrict,
  selectedLabel,
  onRefreshReports,
}: CrowdsourcedFeedProps) {
  const { lang, t, fmt } = usePrefs();
  const [scope, setScope] = useState<"district" | "all">("district");
  const [showForm, setShowForm] = useState(false);
  const [locationName, setLocationName] = useState("");
  const [status, setStatus] = useState<ReportStatus>("safe");
  const [depth, setDepth] = useState(0);
  const [reporter, setReporter] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const visibleReports =
    scope === "all" ? reports : reports.filter((r) => r.district === selectedDistrict);

  const needsDepth = STATUS_META[status].needsDepth;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createReport({
        district: selectedDistrict,
        location_name: locationName || activeName,
        status,
        water_depth_cm: needsDepth ? depth : 0,
        reporter_name: reporter || (lang === "bn" ? "স্থানীয় কৃষক" : "Local Farmer"),
        note,
      });
      setLocationName("");
      setNote("");
      setDepth(0);
      setShowForm(false);
      await onRefreshReports();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvote(id: string) {
    await upvoteReport(id);
    await onRefreshReports();
  }

  const activeCard = districts.find((d) => d.district === selectedDistrict);
  const activeName =
    selectedLabel ||
    (activeCard
      ? lang === "bn"
        ? activeCard.name_bn
        : activeCard.name_en
      : selectedDistrict);

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-[13px] font-medium text-[var(--text-primary)]">{t.fieldReports}</h4>
          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[11px]">
            <button
              type="button"
              onClick={() => setScope("district")}
              className={`h-6 px-2 rounded-[4px] font-medium transition-colors ${
                scope === "district"
                  ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              {activeName}
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`h-6 px-2 rounded-[4px] font-medium transition-colors ${
                scope === "all"
                  ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              {lang === "bn" ? `সারা দেশ (${fmt(reports.length)})` : `All (${reports.length})`}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] transition-opacity hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <span>{showForm ? t.cancel : t.addReport(activeName)}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2 p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px]"
        >
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder={t.locationPlaceholder}
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ReportStatus)}
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
            >
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {lang === "bn" ? STATUS_BN[k] || v.label : v.label}
                </option>
              ))}
            </select>
          </div>
          <div className={`grid ${needsDepth ? "grid-cols-2" : "grid-cols-1"} gap-2`}>
            {needsDepth && (
              <input
                type="number"
                min={0}
                max={600}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value) || 0)}
                placeholder={t.depthPlaceholder}
                className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] font-mono tabular-nums text-[var(--text-primary)]"
              />
            )}
            <input
              type="text"
              placeholder={t.reporterPlaceholder}
              value={reporter}
              onChange={(e) => setReporter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder={t.notePlaceholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-8 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium transition-opacity hover:opacity-90"
          >
            {submitting ? t.submitting : t.submitReport}
          </button>
        </form>
      )}

      {visibleReports.length === 0 ? (
        <div className="py-6 px-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-center space-y-1">
          <p className="text-[13px] text-[var(--text-secondary)]">
            {lang === "bn"
              ? `${activeName} এলাকায় এখনো কোনো মাঠ পর্যায়ের রিপোর্ট জমা পড়েনি`
              : `No community field reports submitted for ${activeName} yet`}
          </p>
          <p className="text-[12px] text-[var(--text-muted)]">
            {lang === "bn"
              ? "কুয়াশা, বৃষ্টি, ফসল বা পানির অবস্থা জানাতে উপরের বোতামে চাপুন"
              : "Use the button above to share local fog, rain, crop, or water conditions"}
          </p>
        </div>
      ) : (
        <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {visibleReports.map((rep) => {
            const meta = STATUS_META[rep.status] || STATUS_META.safe;
            const statusLabel = lang === "bn" ? STATUS_BN[rep.status] || meta.label : meta.label;
            return (
              <div key={rep.id} className="py-3 first:pt-2.5 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]">
                    <span>{rep.location_name}</span>
                    {rep.verified && (
                      <span title="Community verified">
                        <BadgeCheck className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                    {statusLabel}
                  </span>
                </div>
                {rep.note && (
                  <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">{rep.note}</p>
                )}
                <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                  <span className="font-mono tabular-nums">
                    {rep.district}
                    {rep.water_depth_cm > 0 ? ` · ${fmt(rep.water_depth_cm)} cm` : ""} · {rep.reporter_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUpvote(rep.id)}
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-[6px] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-secondary)] font-mono tabular-nums transition-colors"
                  >
                    <ThumbsUp className="w-3 h-3" strokeWidth={1.5} />
                    <span>{fmt(rep.upvotes)}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

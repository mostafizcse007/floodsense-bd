"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BadgeCheck, CheckCircle2, Plus, ThumbsUp, Users } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { createReport, upvoteReport } from "@/lib/api";
import { evaluateFieldCalibration } from "@/lib/forecastInsights";
import { toBnDigits } from "@/lib/i18n";
import type { CommunityReport, DistrictCard, ReportStatus, RiskLevel } from "@/lib/types";

interface CrowdsourcedFeedProps {
  reports: CommunityReport[];
  districts: DistrictCard[];
  selectedDistrict: string;
  selectedLabel?: string;
  activeModelLevel?: RiskLevel;
  onRefreshReports: () => Promise<void>;
}

type WaterPresetId = "dry" | "ankle" | "knee" | "waist" | "chest";

interface WaterPreset {
  id: WaterPresetId;
  labelEn: string;
  labelBn: string;
  depthCm: number;
  status: ReportStatus;
  colorVar: string;
}

const WATER_PRESETS: WaterPreset[] = [
  { id: "dry", labelEn: "Dry", labelBn: "শুকনো", depthCm: 0, status: "safe", colorVar: "var(--risk-low)" },
  { id: "ankle", labelEn: "Ankle", labelBn: "গোড়ালি", depthCm: 15, status: "water_rising", colorVar: "var(--risk-medium)" },
  { id: "knee", labelEn: "Knee", labelBn: "হাঁটু", depthCm: 45, status: "road_blocked", colorVar: "var(--risk-medium)" },
  { id: "waist", labelEn: "Waist", labelBn: "কোমর", depthCm: 90, status: "embankment_risk", colorVar: "var(--risk-high)" },
  { id: "chest", labelEn: "Chest+", labelBn: "বুক সমান", depthCm: 140, status: "shelter_needed", colorVar: "var(--risk-high)" },
];

function resolveReportWaterPreset(rep: CommunityReport): WaterPreset {
  if (rep.water_depth_cm >= 120 || rep.status === "shelter_needed") return WATER_PRESETS[4];
  if (rep.water_depth_cm >= 75 || rep.status === "embankment_risk") return WATER_PRESETS[3];
  if (rep.water_depth_cm >= 35 || rep.status === "road_blocked") return WATER_PRESETS[2];
  if (rep.water_depth_cm > 0 || rep.status === "water_rising" || rep.status === "heavy_rain") return WATER_PRESETS[1];
  return WATER_PRESETS[0];
}

function isKneeDeepOrHigher(rep: CommunityReport): boolean {
  return (
    rep.water_depth_cm >= 35 ||
    rep.status === "road_blocked" ||
    rep.status === "embankment_risk" ||
    rep.status === "shelter_needed"
  );
}

function formatRelativeTime(isoDate: string, nowTs: number, lang: "en" | "bn"): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowTs - ts) / 1000));
  if (diffSec < 60) return lang === "bn" ? "এইমাত্র" : "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === "bn" ? `${toBnDigits(mins)} মি. আগে` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === "bn" ? `${toBnDigits(hrs)} ঘ. আগে` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === "bn" ? `${toBnDigits(days)} দিন আগে` : `${days}d ago`;
}

export default function CrowdsourcedFeed({
  reports,
  districts,
  selectedDistrict,
  selectedLabel,
  activeModelLevel,
  onRefreshReports,
}: CrowdsourcedFeedProps) {
  const { lang, t, fmt } = usePrefs();
  const [scope, setScope] = useState<"district" | "all">("district");
  const [showForm, setShowForm] = useState(false);
  const [locationName, setLocationName] = useState("");
  const [presetId, setPresetId] = useState<WaterPresetId>("knee");
  const [reporter, setReporter] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const visibleReports = useMemo(
    () => (scope === "all" ? reports : reports.filter((r) => r.district === selectedDistrict)),
    [reports, scope, selectedDistrict]
  );

  const selectedPreset = useMemo(
    () => WATER_PRESETS.find((p) => p.id === presetId) ?? WATER_PRESETS[2],
    [presetId]
  );

  const activeCard = districts.find((d) => d.district === selectedDistrict);
  const activeName =
    selectedLabel ||
    (activeCard
      ? lang === "bn"
        ? activeCard.name_bn
        : activeCard.name_en
      : selectedDistrict);

  const sixHoursMs = 6 * 60 * 60 * 1000;
  const recentKneePlusCount = useMemo(() => {
    const pool = scope === "all" ? reports : reports.filter((r) => r.district === selectedDistrict);
    return pool.filter((r) => {
      const ts = Date.parse(r.created_at);
      const isRecent = !Number.isNaN(ts) && nowTs - ts <= sixHoursMs;
      return isRecent && isKneeDeepOrHigher(r);
    }).length;
  }, [reports, scope, selectedDistrict, nowTs, sixHoursMs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createReport({
        district: selectedDistrict,
        location_name: locationName.trim() || activeName,
        status: selectedPreset.status,
        water_depth_cm: selectedPreset.depthCm,
        reporter_name: reporter.trim() || (lang === "bn" ? "স্থানীয় কৃষক" : "Local Farmer"),
        note: note.trim(),
      });
      setLocationName("");
      setNote("");
      setPresetId("knee");
      setShowForm(false);
      await onRefreshReports();
      setNowTs(Date.now());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvote(id: string) {
    await upvoteReport(id);
    await onRefreshReports();
  }

  const calibration = useMemo(
    () =>
      evaluateFieldCalibration(
        reports,
        selectedDistrict,
        activeModelLevel ?? activeCard?.level,
        districts,
        nowTs
      ),
    [reports, selectedDistrict, activeModelLevel, activeCard?.level, districts, nowTs]
  );

  const scopeTitle = scope === "all" ? (lang === "bn" ? "সারা দেশ" : "Bangladesh") : activeName;
  const summaryText =
    lang === "bn"
      ? `গত ৬ ঘণ্টায় ${scopeTitle}-এ হাঁটু-সমান বা বেশি পানির ${toBnDigits(recentKneePlusCount)}টি মাঠ তথ্য`
      : `${recentKneePlusCount} knee-deep+ ${recentKneePlusCount === 1 ? "report" : "reports"} in ${scopeTitle} in last 6h`;

  return (
    <div
      style={{
        background:
          "linear-gradient(135deg, color-mix(in srgb, #f59e0b 8%, var(--bg-card)) 0%, var(--bg-card) 70%)",
      }}
      className="rounded-2xl surface-card border-amber-500/25 p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" strokeWidth={2} />
          </span>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-[14px] font-semibold text-[var(--text-primary)]">{t.fieldReports}</h4>
              {calibration.agreementRatePct !== null && (
                <span
                  data-testid="field-agreement-rate"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[10.5px] font-medium num-tabular text-[var(--text-secondary)]"
                >
                  <CheckCircle2 className="w-3 h-3 text-[var(--risk-low)]" strokeWidth={2} />
                  <span>
                    {lang === "bn"
                      ? `মাঠের সাথে মিল: ${fmt(calibration.agreementRatePct)}%`
                      : `Field agreement: ${fmt(calibration.agreementRatePct)}%`}
                  </span>
                </span>
              )}
            </div>
            <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[11px]">
              <button
                type="button"
                onClick={() => setScope("district")}
                className={`min-h-[36px] sm:min-h-0 sm:h-6 px-2.5 sm:px-2 rounded-[4px] font-medium active:scale-95 transition-all ${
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
                className={`min-h-[36px] sm:min-h-0 sm:h-6 px-2.5 sm:px-2 rounded-[4px] font-medium active:scale-95 transition-all ${
                  scope === "all"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {lang === "bn" ? `সারা দেশ (${fmt(reports.length)})` : `All (${reports.length})`}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="toggle-add-report-btn"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] active:scale-95 transition-all hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <span>{showForm ? t.cancel : t.addReport(activeName)}</span>
        </button>
      </div>

      {/* Corroboration Summary Counter */}
      <div
        data-testid="reports-summary"
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[12px] num-tabular ${
          recentKneePlusCount > 0
            ? "bg-[var(--risk-high)]/8 border-[var(--risk-high)]/25 text-[var(--text-primary)]"
            : "bg-[var(--bg-page)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            recentKneePlusCount > 0 ? "bg-[var(--risk-high)]" : "bg-[var(--text-muted)]"
          }`}
        />
        <span>{summaryText}</span>
      </div>

      {/* Model-Calibration Signal (6h District Comparison + Always-Visible Purpose) */}
      <div
        data-testid="field-calibration-signal"
        className={`rounded-lg border px-3 py-2.5 space-y-1.5 text-[11.5px] ${
          calibration.hasMismatch
            ? "bg-[var(--risk-medium)]/10 border-[var(--risk-medium)]/35 text-[var(--text-primary)]"
            : "bg-[var(--bg-page)]/80 border-[var(--border-hairline)] text-[var(--text-secondary)]"
        }`}
      >
        {calibration.recentCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium">
              {calibration.hasMismatch ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--risk-medium)] shrink-0" strokeWidth={2} />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--risk-low)] shrink-0" strokeWidth={2} />
              )}
              <span>
                {lang === "bn"
                  ? `এই এলাকার গত ৬ ঘণ্টার মাঠ তথ্য (${toBnDigits(calibration.recentCount)} জন) মডেলের পূর্বাভাসের সাথে ${
                      calibration.hasMismatch ? "মিলছে না" : "মিলছে"
                    }`
                  : `Last 6h field reports (${calibration.recentCount}) in this area ${
                      calibration.hasMismatch ? "differ from" : "align with"
                    } the model forecast`}
              </span>
            </div>
            {calibration.hasMismatch && (
              <span
                data-testid="field-mismatch-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--risk-medium)]/15 border border-[var(--risk-medium)]/40 text-[10.5px] font-semibold text-[var(--risk-medium)]"
              >
                {lang === "bn" ? "মডেল ও মাঠ তথ্যে অমিল" : "Model/field mismatch"}
              </span>
            )}
          </div>
        )}
        <p className="text-[11px] text-[var(--text-muted)]">
          {lang === "bn"
            ? "এই তথ্য মডেলের নির্ভুলতা যাচাই ও উন্নত করতে ব্যবহৃত হবে"
            : "This data is used to verify and improve model accuracy"}
        </p>
      </div>

      {showForm && (
        <form
          data-testid="report-form"
          onSubmit={handleSubmit}
          className="space-y-3 p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px]"
        >
          <div className="space-y-1.5">
            <div className="text-[11px] text-[var(--text-muted)]">
              {lang === "bn" ? "পানির উচ্চতা নির্বাচন করুন" : "Select water level"}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Water level">
              {WATER_PRESETS.map((preset) => {
                const active = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`water-preset-${preset.id}`}
                    onClick={() => setPresetId(preset.id)}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11.5px] font-medium transition-colors ${
                      active
                        ? "bg-[var(--bg-raised)] border-[var(--border-strong)] text-[var(--text-primary)]"
                        : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: preset.colorVar }}
                    />
                    <span>{lang === "bn" ? preset.labelBn : preset.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              data-testid="report-location-input"
              placeholder={t.locationPlaceholder}
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <input
              type="text"
              data-testid="report-reporter-input"
              placeholder={t.reporterPlaceholder}
              value={reporter}
              onChange={(e) => setReporter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <textarea
            rows={2}
            data-testid="report-note-input"
            placeholder={t.optionalNotePlaceholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-report-btn"
            className="w-full h-8 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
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
              ? "পানির উচ্চতা, ফসল বা রাস্তার অবস্থা জানাতে উপরের বোতামে চাপুন"
              : "Tap Add above to report water depth, crop, or road status"}
          </p>
        </div>
      ) : (
        <div
          data-testid="reports-list"
          className="max-h-60 overflow-y-auto divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]"
        >
          {visibleReports.map((rep) => {
            const preset = resolveReportWaterPreset(rep);
            const relTime = formatRelativeTime(rep.created_at, nowTs, lang);
            const depthDisplay =
              rep.water_depth_cm > 0
                ? `${lang === "bn" ? preset.labelBn : preset.labelEn} · ${fmt(rep.water_depth_cm)} cm`
                : lang === "bn"
                ? preset.labelBn
                : preset.labelEn;

            return (
              <div key={rep.id} className="py-3 first:pt-2.5 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 text-[13px] font-medium text-[var(--text-primary)]">
                    <span className="truncate">{rep.location_name}</span>
                    {rep.verified && (
                      <span title="Community verified" className="shrink-0">
                        <BadgeCheck className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                      </span>
                    )}
                  </div>
                  <span
                    data-testid="report-level-badge"
                    className="inline-flex items-center gap-1.5 shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium border num-tabular"
                    style={{
                      color: preset.colorVar,
                      borderColor: `color-mix(in srgb, ${preset.colorVar} 35%, transparent)`,
                      backgroundColor: `color-mix(in srgb, ${preset.colorVar} 10%, transparent)`,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: preset.colorVar }}
                    />
                    <span>{depthDisplay}</span>
                  </span>
                </div>
                {rep.note && (
                  <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">{rep.note}</p>
                )}
                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                  <span className="num-tabular truncate">
                    {rep.district}
                    {relTime ? ` · ${relTime}` : ""} · {rep.reporter_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUpvote(rep.id)}
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-[6px] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-secondary)] num-tabular shrink-0 transition-colors"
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

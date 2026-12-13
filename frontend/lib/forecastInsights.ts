import type { CommunityReport, DistrictCard, LocationPackage, RiskLevel } from "@/lib/types";
import { toBnDigits } from "@/lib/i18n";

export interface ProbabilityRange {
  lowProb: number;
  midProb: number;
  highProb: number;
  lowPct: number;
  midPct: number;
  highPct: number;
}

export interface ExplainabilityFactor {
  id: "upstream_rain" | "local_rain" | "soil_saturation" | "river_discharge";
  labelBn: string;
  labelEn: string;
  pct: number;
  severity: RiskLevel;
}

export interface ExplainabilityResult {
  factors: ExplainabilityFactor[];
  summaryBn: string;
  summaryEn: string;
  isApproximate: true;
}

export interface FieldCalibrationResult {
  recentCount: number;
  hasMismatch: boolean;
  isAligned: boolean;
  mismatchDirection: "higher_in_field" | "lower_in_field" | null;
  agreementRatePct: number | null;
  evaluatedCount: number;
}

/**
 * Computes a calibrated uncertainty band around a point flood probability.
 * Spread is widest near 50% (max ±10%) and narrower near 0% or 100% (min ±4%).
 */
export function computeProbabilityRange(probability: number): ProbabilityRange {
  const p = Math.max(0, Math.min(1, probability));
  const halfWidth = Math.max(0.04, Math.min(0.1, 0.04 + 0.12 * Math.sqrt(p * (1 - p))));
  const lowProb = Math.max(0, p - halfWidth);
  const highProb = Math.min(1, p + halfWidth);
  const lowPct = Math.round(lowProb * 100);
  const midPct = Math.round(p * 100);
  const highPct = Math.max(lowPct, Math.round(highProb * 100));
  return { lowProb, midProb: p, highProb, lowPct, midPct, highPct };
}

function severityFromNormalized(norm: number, overallLevel: RiskLevel): RiskLevel {
  if (overallLevel === "Low") {
    return norm >= 0.9 ? "Medium" : "Low";
  }
  if (norm >= 0.75) return "High";
  if (norm >= 0.4) return "Medium";
  return "Low";
}

/**
 * Computes an approximate 4-factor breakdown from LocationPackage telemetry.
 */
export function computeExplainabilityFactors(pkg: LocationPackage): ExplainabilityResult {
  const { flood, current } = pkg;

  const upNorm = Math.min(1.5, Math.max(0.02, flood.upstream_rain_24h / 60));
  const localRainWeighted = flood.rain_24h + 0.5 * flood.forecast_rain_48h;
  const localNorm = Math.min(1.5, Math.max(0.02, localRainWeighted / 60));
  const soilNorm = Math.min(1.2, Math.max(0.05, current.soil_moisture));
  const dischargeNorm = Math.min(1.5, Math.max(0.04, flood.discharge_ratio));

  const raw: Array<{
    id: ExplainabilityFactor["id"];
    labelBn: string;
    labelEn: string;
    score: number;
    severity: RiskLevel;
  }> = [
    {
      id: "upstream_rain",
      labelBn: "উজানের বৃষ্টি (২৪ ঘণ্টা)",
      labelEn: "Upstream rainfall (24h)",
      score: upNorm * 1.15,
      severity: severityFromNormalized(upNorm, flood.level),
    },
    {
      id: "river_discharge",
      labelBn: "নদীর প্রবাহ ও প্রবণতা",
      labelEn: "River discharge trend",
      score: dischargeNorm * 1.2,
      severity: severityFromNormalized(dischargeNorm, flood.level),
    },
    {
      id: "local_rain",
      labelBn: "স্থানীয় বৃষ্টি ও ৪৮ ঘণ্টার পূর্বাভাস",
      labelEn: "Local rainfall & 48h forecast",
      score: localNorm,
      severity: severityFromNormalized(localNorm, flood.level),
    },
    {
      id: "soil_saturation",
      labelBn: "মাটির আর্দ্রতা ও নিষ্কাশন চাপ",
      labelEn: "Soil & drainage saturation",
      score: soilNorm * 0.8,
      severity: severityFromNormalized(soilNorm * 0.85, flood.level),
    },
  ];

  const total = raw.reduce((acc, item) => acc + item.score, 0) || 1;
  const factors: ExplainabilityFactor[] = raw
    .map((item) => ({
      id: item.id,
      labelBn: item.labelBn,
      labelEn: item.labelEn,
      pct: Math.round((item.score / total) * 100),
      severity: item.severity,
    }))
    .sort((a, b) => b.pct - a.pct);

  // Ensure percentages sum cleanly to 100%
  const sum = factors.reduce((acc, f) => acc + f.pct, 0);
  if (factors.length > 0 && sum !== 100) {
    factors[0].pct = Math.max(0, factors[0].pct + (100 - sum));
  }

  const top = factors[0];
  const second = factors[1];
  const summaryBn =
    flood.level === "Low"
      ? `ঝুঁকি কম — বর্তমানে সবচেয়ে বড় প্রভাবক ${top.labelBn} (${toBnDigits(top.pct)}%)`
      : `আজকের ঝুঁকি মূলত ${top.labelBn} (${toBnDigits(top.pct)}%) ও ${second.labelBn} (${toBnDigits(second.pct)}%)-এর কারণে`;
  const summaryEn =
    flood.level === "Low"
      ? `Risk is low — primary signal is ${top.labelEn.toLowerCase()} (${top.pct}%)`
      : `Today's risk is mainly driven by ${top.labelEn.toLowerCase()} (${top.pct}%) and ${second.labelEn.toLowerCase()} (${second.pct}%)`;

  return {
    factors,
    summaryBn,
    summaryEn,
    isApproximate: true,
  };
}

function classifyReportSeverity(rep: CommunityReport): RiskLevel {
  if (
    rep.water_depth_cm >= 75 ||
    rep.status === "embankment_risk" ||
    rep.status === "shelter_needed"
  ) {
    return "High";
  }
  if (
    rep.water_depth_cm > 0 ||
    rep.status === "water_rising" ||
    rep.status === "road_blocked" ||
    rep.status === "heavy_rain"
  ) {
    return "Medium";
  }
  return "Low";
}

function isKneeDeepOrHigher(rep: CommunityReport): boolean {
  return (
    rep.water_depth_cm >= 35 ||
    rep.status === "road_blocked" ||
    rep.status === "embankment_risk" ||
    rep.status === "shelter_needed"
  );
}

function isDryOrSafe(rep: CommunityReport): boolean {
  return rep.water_depth_cm <= 0 && rep.status === "safe";
}

/**
 * Evaluates 6-hour field-report agreement against the active district's model risk level
 * and computes a running agreement rate across all evaluable community reports.
 */
export function evaluateFieldCalibration(
  reports: CommunityReport[],
  districtKey: string,
  modelLevel: RiskLevel | undefined,
  districts: DistrictCard[],
  nowTs: number
): FieldCalibrationResult {
  const sixHoursMs = 6 * 60 * 60 * 1000;
  const recentDistrictReports = reports.filter((r) => {
    if (r.district !== districtKey) return false;
    const ts = Date.parse(r.created_at);
    return !Number.isNaN(ts) && nowTs - ts <= sixHoursMs;
  });

  const recentCount = recentDistrictReports.length;
  let hasMismatch = false;
  let mismatchDirection: "higher_in_field" | "lower_in_field" | null = null;

  if (modelLevel && recentCount > 0) {
    const kneePlus = recentDistrictReports.filter(isKneeDeepOrHigher).length;
    const drySafe = recentDistrictReports.filter(isDryOrSafe).length;

    if (modelLevel === "Low" && kneePlus > 0) {
      hasMismatch = true;
      mismatchDirection = "higher_in_field";
    } else if (modelLevel === "High" && drySafe > 0 && kneePlus === 0) {
      hasMismatch = true;
      mismatchDirection = "lower_in_field";
    }
  }

  // Running agreement rate across all reports matching a known district
  const levelByDistrict = new Map<string, RiskLevel>();
  for (const d of districts) {
    levelByDistrict.set(d.district, d.level);
  }
  if (modelLevel) {
    levelByDistrict.set(districtKey, modelLevel);
  }

  let evaluatedCount = 0;
  let matchedCount = 0;
  for (const rep of reports) {
    const distModel = levelByDistrict.get(rep.district);
    if (!distModel) continue;
    evaluatedCount += 1;
    const repLevel = classifyReportSeverity(rep);
    if (
      repLevel === distModel ||
      (distModel === "Medium" && (repLevel === "Low" || repLevel === "High") && !isKneeDeepOrHigher(rep))
    ) {
      matchedCount += 1;
    }
  }

  const agreementRatePct =
    evaluatedCount > 0 ? Math.round((matchedCount / evaluatedCount) * 100) : null;

  return {
    recentCount,
    hasMismatch,
    isAligned: !hasMismatch,
    mismatchDirection,
    agreementRatePct,
    evaluatedCount,
  };
}

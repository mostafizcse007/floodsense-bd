"use client";

import React from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { CRAFT_EASE, SPRING_SMOOTH } from "@/components/MotionPrimitives";
import { usePrefs } from "@/components/PreferencesProvider";
import type { ModelMetrics } from "@/lib/types";

interface BenchmarkModalProps {
  metrics: ModelMetrics;
  importances?: Record<string, number>;
  onClose: () => void;
}

export default function BenchmarkModal({
  metrics,
  importances,
  onClose,
}: BenchmarkModalProps) {
  const { lang, fmt } = usePrefs();
  const cm = metrics.confusion_matrix || [
    [0, 0],
    [0, 0],
  ];
  const tn = cm[0]?.[0] ?? 0;
  const fp = cm[0]?.[1] ?? 0;
  const fn = cm[1]?.[0] ?? 0;
  const tp = cm[1]?.[1] ?? 0;

  const prePct = Math.round(metrics.pre_crossing_recall * 1000) / 10;
  const persistPrePct = Math.round(metrics.persistence_pre_crossing_recall * 1000) / 10;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Out-of-sample hydrological benchmark"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: CRAFT_EASE }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={SPRING_SMOOTH}
        className="w-full max-w-2xl rounded-2xl surface-card p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[16px] font-medium text-[var(--text-primary)]">
              {lang === "bn"
                ? "বাস্তব তথ্যে মডেল যাচাই (২০১৯–২০২৫)"
                : "Out-of-sample hydrological benchmark (2019–2025)"}
            </h3>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              {lang === "bn"
                ? `প্রশিক্ষণ ২০০০–২০১৮ (${fmt(metrics.n_train)} দিন) · পরীক্ষা ২০১৯–২০২৫ (${fmt(metrics.n_test)} দিন)`
                : `Trained on 2000–2018 (${fmt(metrics.n_train)} rows) · Tested on 2019–2025 (${fmt(metrics.n_test)} rows)`}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)]">
            <div className="text-[12px] text-[var(--text-muted)]">ROC-AUC</div>
            <div className="mt-1 text-[24px] leading-none font-medium num-tabular text-[var(--text-primary)]">
              {fmt(metrics.roc_auc, 3)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)]">
            <div className="text-[12px] text-[var(--text-muted)]">PR-AUC</div>
            <div className="mt-1 text-[24px] leading-none font-medium num-tabular text-[var(--text-primary)]">
              {fmt(metrics.pr_auc, 3)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)]">
            <div className="text-[12px] text-[var(--text-muted)]">
              {lang === "bn" ? "রিকল" : "Recall"}
            </div>
            <div className="mt-1 text-[24px] leading-none font-medium num-tabular text-[var(--risk-low)]">
              {fmt(metrics.recall * 100, 1)}%
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)]">
            <div className="text-[12px] text-[var(--text-muted)]">F1</div>
            <div className="mt-1 text-[24px] leading-none font-medium num-tabular text-[var(--text-primary)]">
              {fmt(metrics.f1, 3)}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] space-y-3">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">
            {lang === "bn"
              ? "বিপৎসীমা অতিক্রমের ২৪–৪৮ ঘণ্টা আগে আগাম সতর্কতা"
              : "24–48h advance warning before river crosses danger level"}
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
            {lang === "bn"
              ? `সাধারণ নিয়ম (নদী বিপৎসীমা পেরোলে সতর্কতা) আগে থেকে ০% আগাম সংকেত দেয়। আমাদের মডেল বিপৎসীমা পেরোনোর আগেই ${fmt(prePct, 1)}% ক্ষেত্রে আগাম সতর্কতা শনাক্ত করে।`
              : `A persistence rule captures 0% of new flood crossings before danger level is crossed. FloodSense BD identifies ${prePct}% of pre-crossing high-flow days 24–48 hours in advance.`}
          </p>
          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="text-[var(--text-primary)]">FloodSense BD</span>
                <span className="num-tabular text-[var(--accent)]">{fmt(prePct, 1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${prePct}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="text-[var(--text-muted)]">
                  {lang === "bn" ? "সাধারণ নিয়ম (Persistence)" : "Persistence baseline"}
                </span>
                <span className="num-tabular text-[var(--text-muted)]">{fmt(persistPrePct, 1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full rounded-full bg-[var(--risk-high)]" style={{ width: "2%" }} />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] space-y-3">
            <div className="text-[13px] font-medium text-[var(--text-primary)]">
              {lang === "bn" ? "কনফিউশন ম্যাট্রিক্স (২০১৯–২০২৫)" : "Confusion matrix (2019–2025)"}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                <div className="text-[var(--text-muted)]">True negatives</div>
                <div className="mt-1 num-tabular font-medium text-[var(--text-primary)]">
                  {fmt(tn)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                <div className="text-[var(--text-muted)]">False alarms</div>
                <div className="mt-1 num-tabular font-medium text-[var(--risk-medium)]">
                  {fmt(fp)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                <div className="text-[var(--text-muted)]">Missed floods</div>
                <div className="mt-1 num-tabular font-medium text-[var(--risk-high)]">
                  {fmt(fn)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                <div className="text-[var(--text-muted)]">Detected floods</div>
                <div className="mt-1 num-tabular font-medium text-[var(--risk-low)]">
                  {fmt(tp)}
                </div>
              </div>
            </div>
          </div>

          {importances && (
            <div className="p-4 rounded-xl bg-[var(--bg-page)] border border-[var(--border-hairline)] space-y-2.5">
              <div className="text-[13px] font-medium text-[var(--text-primary)]">
                {lang === "bn" ? "প্রধান প্রভাবক চলক" : "Permutation importance (PR-AUC)"}
              </div>
              {Object.entries(importances)
                .slice(0, 6)
                .map(([feat, val]) => (
                  <div key={feat} className="flex items-center justify-between text-[12px]">
                    <span className="font-mono text-[var(--text-secondary)]">{feat}</span>
                    <span className="num-tabular text-[var(--text-primary)]">
                      {fmt(val * 100, 1)}%
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="text-[12px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-hairline)]">
          Source: {metrics.data_source}
        </div>
      </motion.div>
    </motion.div>
  );
}

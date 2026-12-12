"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, ExternalLink, Loader2, Send } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import { getTelegramStatus, testSelfTelegram } from "@/lib/api";
import type { TelegramStatus } from "@/lib/types";

interface TelegramAlertCardProps {
  districtKey: string;
  districtName: string;
}

export default function TelegramAlertCard({
  districtKey,
  districtName,
}: TelegramAlertCardProps) {
  const { lang, fmt } = usePrefs();
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [linkToken, setLinkToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const st = await getTelegramStatus();
      setStatus(st);
    } catch {
      // Ignore transient load error
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleTestSelf(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    setPreviewText(null);
    try {
      const res = await testSelfTelegram({
        district: districtKey,
        token: linkToken.trim() || undefined,
      });
      setPreviewText(res.message);
      if (res.delivered) {
        setFeedback(
          lang === "bn"
            ? `${districtName}-এর পরীক্ষামূলক সতর্কবার্তা আপনার টেলিগ্রামে পাঠানো হয়েছে।`
            : `Sent live test alert for ${districtName} to your Telegram.`
        );
      } else if (res.requires_token) {
        setFeedback(
          lang === "bn"
            ? `সতর্কবার্তার নমুনা নিচে দেখানো হলো। সরাসরি আপনার টেলিগ্রামে পেতে বটে /token লিখে পাওয়া কোডটি দিন।`
            : `Preview shown below. Send /token to @${botHandle} on Telegram and paste your code above to receive a live ping.`
        );
      } else {
        setFeedback(
          lang === "bn"
            ? `${districtName}-এর সতর্কবার্তা প্রিভিউ প্রস্তুত।`
            : `Preview generated for ${districtName}.`
        );
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to send test alert");
    } finally {
      setBusy(false);
    }
  }

  const botHandle = status?.username || "TellFloodBot";
  const deepLink = `https://t.me/${botHandle}?start=district_${encodeURIComponent(districtKey)}`;
  const subCount = status?.subscriber_count ?? 0;

  return (
    <div className="rounded-xl surface-card p-4 space-y-3.5">
      {/* Header with aggregate subscriber count only */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
          <h3 className="text-[13px] font-medium text-[var(--text-primary)]">
            {lang === "bn" ? "টেলিগ্রাম বট সতর্কতা" : "Telegram bot alerts"}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] num-tabular">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status?.configured ? "bg-[var(--risk-low)]" : "bg-[var(--risk-medium)]"
            }`}
          />
          {lang === "bn"
            ? `@${botHandle} · ${fmt(subCount)} জন গ্রাহক`
            : `@${botHandle} · ${fmt(subCount)} subscribers`}
        </span>
      </div>

      {/* Public Subscribe on Telegram Deep-Link CTA */}
      <div className="p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 text-[12px]">
          <div className="font-medium text-[var(--text-primary)]">
            {lang === "bn"
              ? `${districtName}-এর স্বয়ংক্রিয় সতর্কতা পান`
              : `Get automatic alerts for ${districtName}`}
          </div>
          <div className="text-[var(--text-muted)]">
            {lang === "bn"
              ? "বটে Start চাপলেই এই জেলার বন্যা, বৃষ্টি ও শীতের বার্তা চালু হবে।"
              : "Tap Start in Telegram to subscribe with zero personal info stored publicly."}
          </div>
        </div>

        <a
          href={deepLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[12px] font-medium hover:opacity-90 transition-opacity shrink-0"
        >
          <span>{lang === "bn" ? "টেলিগ্রামে সাবস্ক্রাইব করুন" : "Subscribe on Telegram"}</span>
          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
        </a>
      </div>

      {/* Safe Self-Test Flow */}
      <form onSubmit={handleTestSelf} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={linkToken}
          onChange={(e) => setLinkToken(e.target.value)}
          placeholder={
            lang === "bn"
              ? "বট /token কোড (ঐচ্ছিক, খালি রাখলে প্রিভিউ)"
              : "Your /token link code (optional for live DM)"
          }
          aria-label="Telegram self-test token"
          className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--bg-raised)] hover:bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] disabled:opacity-40 transition-colors shrink-0"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
          ) : (
            <Send className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
          )}
          <span>
            {lang === "bn" ? "আমার টেলিগ্রামে টেস্ট পাঠান" : "Send test alert to my Telegram"}
          </span>
        </button>
      </form>

      {feedback && <p className="text-[12px] text-[var(--text-secondary)]">{feedback}</p>}

      {previewText && (
        <pre className="p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] font-bn text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
          {previewText}
        </pre>
      )}
    </div>
  );
}

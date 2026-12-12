"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, ExternalLink, Loader2, Radio, Send, Trash2, UserPlus } from "lucide-react";
import { usePrefs } from "@/components/PreferencesProvider";
import {
  broadcastTelegram,
  dispatchTelegram,
  getTelegramStatus,
  getTelegramSubscribers,
  subscribeTelegram,
  unsubscribeTelegram,
} from "@/lib/api";
import type { TelegramStatus, TelegramSubscriber } from "@/lib/types";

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
  const [subscribers, setSubscribers] = useState<TelegramSubscriber[]>([]);
  const [chatId, setChatId] = useState("");
  const [subName, setSubName] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [st, subs] = await Promise.all([getTelegramStatus(), getTelegramSubscribers()]);
      setStatus(st);
      setSubscribers(subs.subscribers);
    } catch {
      // Ignore transient load error
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleSubscribeAndSend(e: React.FormEvent) {
    e.preventDefault();
    if (!chatId.trim()) return;
    setBusy(true);
    setFeedback(null);
    setPreviewText(null);
    try {
      await subscribeTelegram({
        chat_id: chatId.trim(),
        district: districtKey,
        role: "farmer",
        name: subName.trim() || undefined,
      });
      const res = await dispatchTelegram({
        chat_id: chatId.trim(),
        district: districtKey,
        role: "farmer",
        include_voice: true,
      });
      if (res.message) setPreviewText(res.message);
      setFeedback(
        res.delivered
          ? lang === "bn"
            ? `${districtName}-এর বাংলা বার্তা ও অডিও পাঠানো হয়েছে`
            : `Registered and sent live Bangla text + voice to ${res.chat_id}`
          : lang === "bn"
          ? `${districtName}-এর জন্য সাবস্ক্রাইব সংরক্ষিত হয়েছে (লাইভ পাঠাতে TELEGRAM_BOT_TOKEN যোগ করুন)`
          : `Subscribed for ${districtName}. Set TELEGRAM_BOT_TOKEN in .env for live bot delivery.`
      );
      setChatId("");
      setSubName("");
      await refresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleBroadcast(triggerMode: "alerts_only" | "all") {
    setBusy(true);
    setFeedback(null);
    setPreviewText(null);
    try {
      const res = await broadcastTelegram({ trigger_mode: triggerMode, include_voice: true });
      const firstMsg = res.results.find((r) => r.message)?.message;
      if (firstMsg) setPreviewText(firstMsg);
      setFeedback(
        lang === "bn"
          ? `মোট ${fmt(res.total_subscribers)} গ্রাহকের মধ্যে ${fmt(res.dispatched)} জনকে বার্তা ${res.bot_configured ? "পাঠানো হয়েছে" : "প্রস্তুত করা হয়েছে"}`
          : `Dispatched ${res.dispatched} of ${res.total_subscribers} subscribers (${res.skipped_normal} skipped normal)`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    await unsubscribeTelegram(id);
    await refresh();
  }

  const deepLink = status?.username
    ? `https://t.me/${status.username}?start=${encodeURIComponent(districtKey)}`
    : null;

  return (
    <div className="rounded-xl surface-card p-4 space-y-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
          <h3 className="text-[13px] font-medium text-[var(--text-primary)]">
            {lang === "bn" ? "টেলিগ্রাম বট সতর্কতা (বাংলা টেক্সট ও অডিও)" : "Telegram bot alerts"}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] font-mono tabular-nums">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status?.configured ? "bg-[var(--risk-low)]" : "bg-[var(--risk-medium)]"
            }`}
          />
          {status?.configured
            ? `@${status.username || "bot"} · ${fmt(status.subscriber_count)}`
            : lang === "bn"
            ? `প্রিভিউ মোড · ${fmt(subscribers.length)} গ্রাহক`
            : `Preview · ${subscribers.length} subscribers`}
        </span>
      </div>

      {/* Deep-link / Bot command hint */}
      <div className="p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="text-[var(--text-secondary)]">
          {deepLink ? (
            <span>
              {lang === "bn"
                ? `${districtName}-এর সতর্কতা পেতে টেলিগ্রামে বট চালু করুন:`
                : `Subscribe directly in Telegram for ${districtName}:`}
            </span>
          ) : (
            <span className="font-mono text-[11.5px]">
              /start {districtKey} · /weather {districtKey}
            </span>
          )}
        </div>

        {deepLink && (
          <a
            href={deepLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--accent)] hover:opacity-90"
          >
            <span>{lang === "bn" ? "টেলিগ্রামে খুলুন" : "Open in Telegram"}</span>
            <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
          </a>
        )}
      </div>

      {/* Subscribe + Instant Test Send Form */}
      <form onSubmit={handleSubscribeAndSend} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          value={chatId}
          onChange={(e) => setChatId(e.target.value)}
          placeholder={lang === "bn" ? "টেলিগ্রাম Chat ID বা @username" : "Telegram chat ID"}
          className="sm:col-span-5 h-9 px-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <input
          type="text"
          value={subName}
          onChange={(e) => setSubName(e.target.value)}
          placeholder={lang === "bn" ? "নাম (ঐচ্ছিক)" : "Name (optional)"}
          className="sm:col-span-3 h-9 px-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={busy || !chatId.trim()}
          className="sm:col-span-4 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[12px] font-medium disabled:opacity-40 transition-opacity hover:opacity-90"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
          ) : (
            <UserPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
          )}
          <span>{lang === "bn" ? "সাবস্ক্রাইব ও পাঠান" : "Subscribe & send"}</span>
        </button>
      </form>

      {/* Broadcast & Subscribers List */}
      {subscribers.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--text-muted)]">
              {lang === "bn" ? "নিবন্ধিত তালিকা" : "Subscribed farmers"}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBroadcast("alerts_only")}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[11.5px] font-medium text-[var(--text-primary)]"
              >
                <Radio className="w-3 h-3 text-[var(--accent)]" strokeWidth={1.5} />
                <span>{lang === "bn" ? "সতর্কতা ব্রডকাস্ট" : "Broadcast alerts"}</span>
              </button>
              <button
                type="button"
                onClick={() => handleBroadcast("all")}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[11.5px] text-[var(--text-secondary)]"
              >
                <Send className="w-3 h-3" strokeWidth={1.5} />
                <span>{lang === "bn" ? "সবাইকে পাঠান" : "Send daily to all"}</span>
              </button>
            </div>
          </div>

          <div className="max-h-28 overflow-y-auto divide-y divide-[var(--border-hairline)]">
            {subscribers.map((s) => (
              <div
                key={s.chat_id}
                className="py-1.5 flex items-center justify-between text-[12px]"
              >
                <span className="text-[var(--text-primary)] font-mono">
                  {s.name || s.chat_id}{" "}
                  <span className="text-[var(--text-muted)] font-sans">· {s.district}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(s.chat_id)}
                  aria-label="Remove subscriber"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--risk-high)]"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {feedback && <p className="text-[12px] text-[var(--text-secondary)]">{feedback}</p>}

      {previewText && (
        <pre className="p-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] font-bn text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
          {previewText}
        </pre>
      )}
    </div>
  );
}

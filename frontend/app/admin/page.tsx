"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Loader2, Radio, Send, ShieldCheck, Trash2 } from "lucide-react";
import {
  broadcastAdminTelegram,
  getAdminTelegramSubscribers,
  sendDailyAdminTelegram,
  unsubscribeAdminTelegram,
} from "@/lib/api";
import type { TelegramSubscriber } from "@/lib/types";

export default function AdminPage() {
  const [adminKey, setAdminKey] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [subscribers, setSubscribers] = useState<TelegramSubscriber[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadSubscribers(keyToUse: string) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await getAdminTelegramSubscribers(keyToUse);
      setSubscribers(res.subscribers);
      setAuthenticated(true);
    } catch (err) {
      setAuthenticated(false);
      setSubscribers([]);
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!adminKey.trim()) return;
    await loadSubscribers(adminKey.trim());
  }

  async function handleBroadcast(mode: "alerts_only" | "all") {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      if (mode === "all") {
        const res = await sendDailyAdminTelegram(adminKey.trim());
        setFeedback(`Daily bulletin dispatched to ${res.dispatched} of ${res.total_subscribers} subscribers.`);
      } else {
        const res = await broadcastAdminTelegram({ trigger_mode: "alerts_only" }, adminKey.trim());
        setFeedback(
          `Alert broadcast dispatched to ${res.dispatched} of ${res.total_subscribers} (${res.skipped_normal} normal skipped).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(chatId: string) {
    setBusy(true);
    setError(null);
    try {
      await unsubscribeAdminTelegram(chatId, adminKey.trim());
      setSubscribers((prev) => prev.filter((s) => s.chat_id !== chatId));
      setFeedback(`Removed subscriber ${chatId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove subscriber");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.5} />
            <h1 className="text-[18px] font-medium">FloodSense BD · Telegram Admin</h1>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg surface-card text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Back to dashboard</span>
          </Link>
        </div>

        <form onSubmit={handleUnlock} className="rounded-xl surface-card p-5 space-y-3">
          <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
            Admin API Key (`X-Admin-Key`)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <KeyRound
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="password"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder="Enter ADMIN_API_KEY"
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[13px] font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !adminKey.trim()}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[12px] font-medium disabled:opacity-40"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{authenticated ? "Refresh" : "Unlock Admin"}</span>
            </button>
          </div>
          {error && <p className="text-[12px] text-[var(--risk-high)]">{error}</p>}
          {feedback && <p className="text-[12px] text-[var(--risk-low)]">{feedback}</p>}
        </form>

        {authenticated && (
          <div className="rounded-xl surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] font-medium">
                Subscribers ({subscribers.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBroadcast("alerts_only")}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[12px] font-medium"
                >
                  <Radio className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
                  <span>Broadcast alerts</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBroadcast("all")}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-page)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-secondary)]"
                >
                  <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Send daily to all</span>
                </button>
              </div>
            </div>

            {subscribers.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">No active subscribers.</p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {subscribers.map((s) => (
                  <div key={s.chat_id} className="py-2.5 flex items-center justify-between text-[12px]">
                    <div className="space-x-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {s.name || s.chat_id}
                      </span>
                      <span className="font-mono text-[var(--text-muted)]">({s.chat_id})</span>
                      <span className="text-[var(--text-secondary)]">· {s.district}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(s.chat_id)}
                      aria-label={`Remove ${s.chat_id}`}
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--risk-high)]"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

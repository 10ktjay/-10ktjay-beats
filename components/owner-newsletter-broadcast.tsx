"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type SubscriberPreview = {
  id: string;
  email: string;
  offer: string | null;
  created_at: string;
};

export function OwnerNewsletterBroadcast() {
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [count, setCount] = useState(0);
  const [unsubscribedCount, setUnsubscribedCount] = useState(0);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [subscribers, setSubscribers] = useState<SubscriberPreview[]>([]);
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [body, setBody] = useState("");
  const [lastResult, setLastResult] = useState<string | null>(null);

  const flash = useCallback((tone: "ok" | "error", message: string) => {
    setToast({ tone, message });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/owner/newsletter");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        count?: number;
        unsubscribedCount?: number;
        ownerEmail?: string;
        subscribers?: SubscriberPreview[];
      } | null;
      if (!response.ok || !data?.ok) {
        flash("error", data?.error ?? "Could not load subscribers.");
        return;
      }
      setCount(data.count ?? 0);
      setUnsubscribedCount(data.unsubscribedCount ?? 0);
      setOwnerEmail(data.ownerEmail ?? "");
      setSubscribers(data.subscribers ?? []);
    } catch {
      flash("error", "Newsletter API unreachable.");
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(mode: "test" | "all") {
    if (mode === "all") {
      const confirmed = window.confirm(
        `Send this broadcast to all ${count} active subscriber${count === 1 ? "" : "s"}?\n\nThis cannot be undone.`,
      );
      if (!confirmed) return;
    }

    setPending(true);
    setLastResult(null);
    try {
      const response = await fetch("/api/owner/newsletter/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, subject, previewText, body }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        sent?: number;
        failed?: number;
        recipientCount?: number;
      } | null;
      if (!response.ok || !data?.ok) {
        flash("error", data?.error ?? "Send failed.");
        setLastResult(data?.error ?? "Send failed.");
        return;
      }
      const summary = `${data.sent ?? 0} sent / ${data.failed ?? 0} failed${
        data.recipientCount != null ? ` of ${data.recipientCount}` : ""
      }`;
      setLastResult(data.message ?? summary);
      flash("ok", data.message ?? summary);
      if (mode === "all") void load();
    } catch {
      flash("error", "Could not reach broadcast API.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      {toast ? <Banner tone={toast.tone}>{toast.message}</Banner> : null}
      {loading ? <p className="text-sm text-[#D1D5DB]">Loading subscribers…</p> : null}

      {!loading ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-white/10 bg-black/30 px-4 py-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Active subscribers</p>
              <p className="mt-1 text-2xl font-semibold text-[#F3F4F6]">{count}</p>
              <p className="mt-1 text-xs text-[#D1D5DB]">
                {unsubscribedCount > 0 ? `${unsubscribedCount} unsubscribed · ` : null}
                Owner test inbox: {ownerEmail || "—"}
              </p>
            </div>
            <a href="/api/owner/newsletter/export" className={ghostButton}>
              Export CSV
            </a>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Compose broadcast</p>
            <Field label="Subject">
              <input
                className={inputClass}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="New drops this week"
                maxLength={180}
              />
            </Field>
            <Field label="Preview text (optional)">
              <input
                className={inputClass}
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                placeholder="Shown in inbox previews"
                maxLength={180}
              />
            </Field>
            <Field label="Message body (plain or light markdown)">
              <textarea
                className={inputClass}
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={"Hey —\n\nFresh leases are up. **Tap in** before they’re gone.\n\n[Shop beats](https://www.10kundergroundmix.com/beats)"}
              />
            </Field>
            <p className="text-[11px] leading-5 text-[#9CA3AF]">
              Emails use the dark branded template (#0D0D0D / #E11D2E) with a per-recipient unsubscribe link.
              Sends go one-to-one via Resend batch — other emails are never exposed.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={ghostButton}
                disabled={pending || !subject.trim() || !body.trim()}
                onClick={() => void send("test")}
              >
                {pending ? "Sending…" : "Send Test to Me"}
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={pending || !subject.trim() || !body.trim() || count < 1}
                onClick={() => void send("all")}
              >
                {pending ? "Sending…" : `Send to All (${count})`}
              </button>
            </div>
            {lastResult ? (
              <p className="text-sm text-[#D1D5DB]">
                Status: <span className="font-medium text-[#F3F4F6]">{lastResult}</span>
              </p>
            ) : null}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">
              Recent active (up to 200)
            </p>
            <ul className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-2">
              {subscribers.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-[#D1D5DB]"
                >
                  <span className="font-medium text-[#F3F4F6]">{row.email}</span>
                  <span className="text-xs">
                    {row.offer ?? "—"} · {row.created_at ? new Date(row.created_at).toLocaleDateString() : ""}
                  </span>
                </li>
              ))}
              {!subscribers.length ? (
                <li className="px-2 py-3 text-sm text-[#D1D5DB]">
                  No active subscribers yet. Signups via the site form land here after you paste the SQL.
                </li>
              ) : null}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}

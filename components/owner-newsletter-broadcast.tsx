"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { OccSubPanel, OccSubTabBar } from "@/components/occ-sub-tabs";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { formatAttachmentBytes } from "@/lib/newsletter-attachments";
import {
  CLIENT_MULTIPART_THRESHOLD_BYTES,
  formatHttpError,
  uploadFileDirectToR2,
} from "@/lib/admin-upload-client";

type NewsletterSub = "compose" | "subscribers";

type SubscriberPreview = {
  id: string;
  email: string;
  offer: string | null;
  created_at: string;
};

type AttachmentRow = {
  id: string;
  filename: string;
  size: number;
  contentType: string;
  status: "uploading" | "ready" | "error";
  percent: number;
  key?: string;
  url?: string;
  error?: string;
  mode?: "put" | "multipart";
};

export function OwnerNewsletterBroadcast({
  sub: controlledSub,
  onSubChange,
}: {
  sub?: string;
  onSubChange?: (id: string) => void;
} = {}) {
  const [localSub, setLocalSub] = useState<NewsletterSub>("compose");
  const sub: NewsletterSub =
    controlledSub === "compose" || controlledSub === "subscribers" ? controlledSub : localSub;
  const setSub = (id: string) => {
    if (onSubChange) onSubChange(id);
    else if (id === "compose" || id === "subscribers") setLocalSub(id);
  };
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
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());

  const uploadsInFlight = useMemo(
    () => attachments.some((row) => row.status === "uploading"),
    [attachments],
  );
  const readyAttachments = useMemo(
    () => attachments.filter((row) => row.status === "ready" && row.key),
    [attachments],
  );
  const sendBlocked = pending || uploadsInFlight || !subject.trim() || !body.trim();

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

  useEffect(() => {
    return () => {
      for (const controller of abortMapRef.current.values()) controller.abort();
      abortMapRef.current.clear();
    };
  }, []);

  function patchAttachment(id: string, patch: Partial<AttachmentRow>) {
    setAttachments((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  async function uploadOne(file: File) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const controller = new AbortController();
    abortMapRef.current.set(id, controller);
    setAttachments((rows) => [
      ...rows,
      {
        id,
        filename: file.name,
        size: file.size,
        contentType: file.type || "application/octet-stream",
        status: "uploading",
        percent: 0,
        mode: file.size >= CLIENT_MULTIPART_THRESHOLD_BYTES ? "multipart" : "put",
      },
    ]);

    try {
      const uploaded = await uploadFileDirectToR2(file, "newsletter", {
        signal: controller.signal,
        presignPath: "/api/admin/r2/presign",
        onProgress: (progress) => {
          patchAttachment(id, {
            percent: progress.percent,
            mode: progress.mode,
          });
        },
      });
      patchAttachment(id, {
        status: "ready",
        percent: 100,
        key: uploaded.key,
        url: uploaded.url,
        contentType: uploaded.contentType,
        mode: uploaded.mode,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setAttachments((rows) => rows.filter((row) => row.id !== id));
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : formatHttpError(new Response(null, { status: 500 }), null, "Upload failed.");
      patchAttachment(id, { status: "error", error: message, percent: 0 });
      flash("error", `${file.name}: ${message}`);
    } finally {
      abortMapRef.current.delete(id);
    }
  }

  function queueFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    for (const file of files) {
      void uploadOne(file);
    }
  }

  function removeAttachment(id: string) {
    const controller = abortMapRef.current.get(id);
    if (controller) {
      controller.abort();
      abortMapRef.current.delete(id);
    }
    setAttachments((rows) => rows.filter((row) => row.id !== id));
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files?.length) queueFiles(event.dataTransfer.files);
  }

  async function send(mode: "test" | "all") {
    if (uploadsInFlight) {
      flash("error", "Wait for file uploads to finish before sending.");
      return;
    }
    if (attachments.some((row) => row.status === "error")) {
      flash("error", "Remove failed uploads before sending.");
      return;
    }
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
        body: JSON.stringify({
          mode,
          subject,
          previewText,
          body,
          attachments: readyAttachments.map((row) => ({
            key: row.key,
            filename: row.filename,
            size: row.size,
            contentType: row.contentType,
            url: row.url,
          })),
        }),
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
        <div className="space-y-4">
          <OccSubTabBar
            aria-label="Newsletter sections"
            items={[
              { id: "compose", label: "Compose Broadcast", shortLabel: "Compose" },
              {
                id: "subscribers",
                label: "Subscribers",
                shortLabel: "List",
                badge: String(count),
              },
            ]}
            value={sub}
            onChange={setSub}
          />

          <OccSubPanel when="compose" active={sub}>
          <div className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Compose broadcast</p>
            <p className="text-xs text-[#D1D5DB]">
              {count} active · Owner test inbox: {ownerEmail || "—"}
              {unsubscribedCount > 0 ? ` · ${unsubscribedCount} unsubscribed` : null}
            </p>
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

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">
                File attachments (direct to R2)
              </p>
              <div
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  setDragging(false);
                }}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                className={
                  dragging
                    ? "cursor-pointer rounded-xl border border-[#E11D2E]/60 bg-[#E11D2E]/10 px-4 py-8 text-center"
                    : "cursor-pointer rounded-xl border border-dashed border-white/20 bg-black/20 px-4 py-8 text-center hover:border-[#C81D48]/50"
                }
              >
                <p className="text-sm font-medium text-[#F3F4F6]">Drop files here or click to browse</p>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  Multi-file · auto multipart at ≥ 100 MB (same as Upload Center) · up to 2 GB each
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files?.length) queueFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>

              {attachments.length ? (
                <ul className="mt-3 space-y-2">
                  {attachments.map((row) => (
                    <li
                      key={row.id}
                      className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-[#D1D5DB]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[#F3F4F6]">{row.filename}</p>
                          <p className="text-xs">
                            {formatAttachmentBytes(row.size)}
                            {row.mode ? ` · ${row.mode}` : ""}
                            {row.status === "uploading" ? ` · ${row.percent}%` : null}
                            {row.status === "ready" ? " · ready" : null}
                            {row.status === "error" ? ` · ${row.error ?? "failed"}` : null}
                          </p>
                          {row.status === "uploading" ? (
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] transition-[width]"
                                style={{ width: `${Math.max(2, row.percent)}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                        <button type="button" className={ghostButton} onClick={() => removeAttachment(row.id)}>
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <p className="text-[11px] leading-5 text-[#9CA3AF]">
              Emails use the dark branded template (#0D0D0D / #E11D2E) with download cards and a per-recipient
              unsubscribe link. Payload stores R2 keys only — never file bytes. Sends stay one-to-one via Resend.
            </p>
            {uploadsInFlight ? (
              <p className="text-xs text-[#E11D2E]">Uploads in progress — Send Test / Send to All stay locked.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={ghostButton}
                disabled={sendBlocked}
                onClick={() => void send("test")}
              >
                {pending ? "Sending…" : uploadsInFlight ? "Uploading…" : "Send Test to Me"}
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={sendBlocked || count < 1}
                onClick={() => void send("all")}
              >
                {pending ? "Sending…" : uploadsInFlight ? "Uploading…" : `Send to All (${count})`}
              </button>
            </div>
            {lastResult ? (
              <p className="text-sm text-[#D1D5DB]">
                Status: <span className="font-medium text-[#F3F4F6]">{lastResult}</span>
              </p>
            ) : null}
          </div>
          </OccSubPanel>

          <OccSubPanel when="subscribers" active={sub} className="space-y-4">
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
          </OccSubPanel>
        </div>
      ) : null}
    </div>
  );
}

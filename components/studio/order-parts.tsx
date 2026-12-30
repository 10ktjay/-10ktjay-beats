"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { cx } from "@/lib/format";
import { formatDay, formatSession, isValidDate, STUDIO_TZ } from "@/lib/studio/calendar";
import { errorText, studioFetch, usd } from "@/lib/studio/client";
import { MEETING_PENDING_COPY, PREVIEW_READY_COPY, type StudioPolicy } from "@/lib/studio/config";
import type { AgreementReceipt, OrderView } from "@/lib/studio/types";
import { CalendarButtons, NoteComposer, NoteList, seekMedia, smallButton } from "@/components/studio/shared";
import { Banner, primaryButton } from "@/components/ui";

export const isActiveOrder = (o: OrderView) => o.paymentStatus === "deposit_paid" || o.paymentStatus === "paid_in_full";

export function shortDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: STUDIO_TZ, month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
}

export function workStatus(status: string) {
  return status ? status.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase()) : "";
}

export function SessionInfo({ order }: { order: OrderView }) {
  const active = isActiveOrder(order);
  return (
    <div className="space-y-3 text-sm text-[#D1D5DB]">
      {order.sessionStart ? (
        <p className="font-semibold text-white">
          {formatSession(order.sessionStart, order.timezone)} <span className="font-normal text-[#A1A1AA]">({order.timezone})</span>
        </p>
      ) : order.scheduleConflict ? (
        <p>Your payment went through, but that time was taken. The studio will contact you to pick a new one.</p>
      ) : order.desiredDate && isValidDate(order.desiredDate) ? (
        <p>Desired delivery date: {formatDay(order.desiredDate)}</p>
      ) : null}
      {order.meetingNeeded && active ? (
        <div className="space-y-2">
          <p>Call: {order.meetingPlatform || "Platform to be confirmed"}</p>
          {order.meetingUrl ? (
            <a href={order.meetingUrl} target="_blank" rel="noopener noreferrer" className={primaryButton}>
              Join {order.meetingPlatform || "meeting"}
            </a>
          ) : (
            <p className="text-[#A1A1AA]">{MEETING_PENDING_COPY}</p>
          )}
          {order.meetingNote ? <p className="break-words whitespace-pre-wrap text-[#A1A1AA]">Your note: {order.meetingNote}</p> : null}
        </div>
      ) : null}
      {order.calendar ? <CalendarButtons calendar={order.calendar} /> : null}
    </div>
  );
}

export function PayInvoiceButton({ order, token }: { order: OrderView; token?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inv = order.customInvoice;
  if (!inv || inv.status !== "sent" || order.paymentStatus !== "pending") return null;
  const label =
    order.paymentOption === "deposit"
      ? `Pay 50% Deposit · ${usd(inv.initialDueCents)}`
      : `Pay Invoice · ${usd(inv.initialDueCents)}`;
  async function pay() {
    setBusy(true);
    setError("");
    try {
      const { url } = await studioFetch<{ url: string }>(`/api/studio/orders/${order.id}/pay`, { method: "POST", token });
      window.location.href = url;
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className={primaryButton} disabled={busy} onClick={() => void pay()}>
        {busy ? "Opening checkout…" : label}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-[#FF8FA3]">{error}</p> : null}
    </div>
  );
}

export function PayBalanceButton({ order, token }: { order: OrderView; token?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (order.paymentStatus !== "deposit_paid" || order.balanceCents <= 0) return null;
  async function pay() {
    setBusy(true);
    setError("");
    try {
      const { url } = await studioFetch<{ url: string }>(`/api/studio/orders/${order.id}/balance`, { method: "POST", token });
      window.location.href = url;
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className={primaryButton} disabled={busy} onClick={() => void pay()}>
        {busy ? "Opening checkout…" : `Pay Remaining 50% Balance · ${usd(order.balanceCents)}`}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-[#FF8FA3]">{error}</p> : null}
    </div>
  );
}

export function PreviewPlayer({
  order,
  token,
  mediaRef,
}: {
  order: OrderView;
  token?: string | null;
  mediaRef: RefObject<HTMLMediaElement | null>;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const resumeAt = useRef(0);
  const retried = useRef(false);

  useEffect(() => {
    let active = true;
    studioFetch<{ url: string }>(`/api/studio/orders/${order.id}/preview`, { token })
      .then((data) => {
        if (!active) return;
        setError("");
        setUrl(data.url);
      })
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, [order.id, token, attempt]);

  function refresh() {
    resumeAt.current = mediaRef.current?.currentTime || resumeAt.current;
    setError("");
    setAttempt((n) => n + 1);
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm text-[#FF8FA3]" role="alert">
        {error}
        <button type="button" className={smallButton} onClick={refresh}>Reload preview</button>
      </div>
    );
  }
  if (!url) return <p className="text-sm text-[#A1A1AA]" role="status">Loading preview…</p>;

  const props = {
    src: url,
    controls: true,
    controlsList: "nodownload noremoteplayback",
    disablePictureInPicture: true,
    preload: "metadata" as const,
    draggable: false,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onLoadedMetadata: () => {
      retried.current = false;
      if (mediaRef.current && resumeAt.current) mediaRef.current.currentTime = resumeAt.current;
    },
    onError: () => {
      // Signed links expire; fetch a fresh one once.
      if (!retried.current) {
        retried.current = true;
        refresh();
      } else setError("The preview couldn't load.");
    },
  };
  const setRef = (el: HTMLMediaElement | null) => {
    mediaRef.current = el;
  };
  return order.preview?.kind === "video" ? (
    <video ref={setRef} playsInline className="max-h-[70vh] w-full rounded-xl bg-black" aria-label="Project preview" {...props} />
  ) : (
    <audio ref={setRef} className="w-full" aria-label="Project preview" {...props} />
  );
}

export function Revisions({
  order,
  token,
  mediaRef,
  onChange,
}: {
  order: OrderView;
  token?: string | null;
  mediaRef: RefObject<HTMLMediaElement | null>;
  onChange: (order: OrderView) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const drafts = order.notes.filter((n) => !n.submitted && n.authorRole === "client").length;
  const extra = order.extraRevisionCents > 0 ? `Extra revisions are +${usd(order.extraRevisionCents)} each.` : "Ask the studio about extra revisions.";
  const included = order.revisionsLabel || (order.revisionsIncluded ? `${order.revisionsIncluded} revisions` : "");
  const overLimit = order.revisionRounds >= order.revisionsIncluded;

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setSent(false);
    try {
      const data = await studioFetch<{ order: OrderView }>(`/api/studio/orders/${order.id}/notes`, { body, token });
      onChange(data.order);
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" data-revisions>
      <h3 className="font-display text-base font-semibold text-white">Revision notes</h3>
      <p className="text-sm text-[#CBD5E1]">
        {included ? `Included: ${included}.` : "No revisions are included with this package."} {order.revisionRounds} {order.revisionRounds === 1 ? "round" : "rounds"} used. {extra}
      </p>
      <NoteComposer id={`rev-${order.id}`} mediaRef={mediaRef} busy={busy} onAdd={(text, timestampSeconds) => send({ action: "add", text, timestampSeconds })} />
      <NoteList
        notes={order.notes}
        onSeek={order.preview ? (s) => seekMedia(mediaRef, s) : undefined}
        onDelete={(note) => void send({ action: "delete", noteId: note.id })}
      />
      {drafts && overLimit ? <p className="text-sm text-amber-200">This round goes beyond your included revisions. {extra}</p> : null}
      <button
        type="button"
        className={primaryButton}
        disabled={busy || !drafts}
        onClick={async () => {
          if (await send({ action: "submit" })) setSent(true);
        }}
      >
        Submit Revision Request{drafts ? ` (${drafts})` : ""}
      </button>
      {error ? <Banner tone="error">{error}</Banner> : null}
      {sent ? <Banner tone="ok">Revision request sent to the studio.</Banner> : null}
    </div>
  );
}

export function FinalFiles({ order, policy }: { order: OrderView; policy: StudioPolicy }) {
  if (order.paymentStatus === "deposit_paid") {
    return (
      <p className="rounded-xl border border-white/10 bg-black/25 p-3 text-sm text-[#CBD5E1]">
        <span aria-hidden="true">🔒 </span>Final files are locked until the remaining balance is paid.
      </p>
    );
  }
  if (order.paymentStatus !== "paid_in_full") return null;
  return (
    <div className="space-y-2">
      {order.final ? (
        <div className="flex flex-wrap items-center gap-3">
          <a href={order.final.url} className={primaryButton} rel="noreferrer">Download Final Files</a>
          <span className="min-w-0 text-sm break-all text-[#CBD5E1]">{order.final.name}</span>
        </div>
      ) : (
        <p className="text-sm text-[#CBD5E1]">Paid in full. Your final files will appear here when they&apos;re ready.</p>
      )}
      <p className="text-xs leading-5 text-[#A1A1AA]">
        {policy.retention}
        {order.retentionUntil ? ` Available through ${shortDate(order.retentionUntil)}.` : ""}
      </p>
    </div>
  );
}

export function Delivery({
  order,
  token,
  policy,
  onChange,
  highlightPay = false,
  showPay = true,
  showFinal = true,
}: {
  order: OrderView;
  token?: string | null;
  policy: StudioPolicy;
  onChange: (order: OrderView) => void;
  highlightPay?: boolean;
  showPay?: boolean;
  showFinal?: boolean;
}) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  if (!isActiveOrder(order)) return null;
  const owing = order.paymentStatus === "deposit_paid";
  return (
    <div className="space-y-5">
      {owing && (order.preview || showPay) ? (
        <div
          id={showPay ? "pay" : undefined}
          className={cx("scroll-mt-28 space-y-3 rounded-xl border p-4", highlightPay ? "border-[#E11D2E] bg-[#E11D2E]/15" : "border-[#E11D2E]/35 bg-[#E11D2E]/[0.08]")}
        >
          <p className="font-semibold text-white">{order.preview ? PREVIEW_READY_COPY : `Remaining balance: ${usd(order.balanceCents)}`}</p>
          {showPay ? <PayBalanceButton order={order} token={token} /> : null}
        </div>
      ) : null}
      {order.preview ? (
        <div className="space-y-2">
          <h3 className="font-display text-base font-semibold text-white">Preview</h3>
          <PreviewPlayer order={order} token={token} mediaRef={mediaRef} />
          {owing ? <p className="text-xs text-[#A1A1AA]">Streaming only until the balance is paid.</p> : null}
        </div>
      ) : null}
      {order.preview || order.notes.length ? (
        <Revisions order={order} token={token} mediaRef={mediaRef} onChange={onChange} />
      ) : (
        <p className="text-sm text-[#A1A1AA]">Revision notes open here once your preview is ready.</p>
      )}
      {showFinal ? <FinalFiles order={order} policy={policy} /> : null}
    </div>
  );
}

export function ReceiptLines({ receipt }: { receipt: AgreementReceipt }) {
  return (
    <div className="space-y-1 text-sm text-[#CBD5E1]">
      <p className="font-semibold text-white">{receipt.title}</p>
      <p className="break-words">Signed by {receipt.name} ({receipt.email})</p>
      <p>Accepted {formatSession(receipt.acceptedAt)}</p>
      <p className="font-mono text-[11px] break-all text-[#A1A1AA]">SHA-256 {receipt.hash}</p>
      <a href={`/agreement?v=${encodeURIComponent(receipt.version)}`} target="_blank" rel="noopener noreferrer" className="inline-block text-xs underline underline-offset-2">
        Read the signed agreement
      </a>
    </div>
  );
}

"use client";

import { useState, type RefObject } from "react";
import { cx } from "@/lib/format";
import { calendarLinks } from "@/lib/studio/calendar";
import { addonSaveAmount, formatTimestamp, parseTimestamp, type AddonConfig, type StudioPolicy } from "@/lib/studio/config";
import { usd } from "@/lib/studio/client";
import type { OrderView, PaymentStatus, RevisionNote } from "@/lib/studio/types";
import { inputClass, PopularBadge, primaryButton } from "@/components/ui";

export const glass = "rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl";
export const smallButton =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:border-[#E11D2E]/60 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40";

export function PromoBadge({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300/50 bg-amber-300/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-amber-200 uppercase">
      {label}
    </span>
  );
}

export function SaveBadge({ amount }: { amount: number | null | undefined }) {
  if (!amount || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  return (
    <span className="inline-flex items-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FF8FA3] uppercase">
      Save ${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}
    </span>
  );
}

export function AddonBadges({ addon, regular, current }: { addon: AddonConfig; regular?: number; current?: number }) {
  const save = regular != null && current != null ? addonSaveAmount(addon, regular, current) : addonSaveAmount(addon);
  if (!addon.popular && !addon.promoBadge && !save) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {addon.popular ? <PopularBadge /> : null}
      <SaveBadge amount={save} />
      <PromoBadge label={addon.promoBadge} />
    </span>
  );
}

export function AddonMeta({ addon }: { addon: AddonConfig }) {
  const line = [addon.turnaround, addon.revisions].filter(Boolean).join(" · ");
  return line ? <span className="mt-1.5 block text-xs text-[#CBD5E1]">{line}</span> : null;
}

/** Compact deposit and balance terms for a service card. */
export function CardDepositTerms({ price, policy }: { price: number; policy: StudioPolicy }) {
  const cents = Math.round(price * 100);
  return (
    <span className="mt-3 block border-t border-white/10 pt-2 text-[11px] leading-4 text-[#CBD5E1]" data-deposit-terms>
      {cents >= 100 ? (
        <span className="mb-1 block text-xs font-semibold text-white">
          {usd(Math.round(cents / 2))} deposit (50%) or pay in full
        </span>
      ) : null}
      <span className="block">{policy.deposit}</span>
      <span className="mt-1 block">{policy.balance}</span>
    </span>
  );
}

export function PolicyNote({ policy, className }: { policy: StudioPolicy; className?: string }) {
  return (
    <div className={cx("rounded-xl border border-[#E11D2E]/30 bg-[#E11D2E]/[0.06] p-3 text-xs leading-5 text-[#E5E7EB]", className)}>
      <p>{policy.deposit}</p>
      <p className="mt-1.5">{policy.balance}</p>
    </div>
  );
}

const STATUS: Record<PaymentStatus, [string, string]> = {
  pending: ["Awaiting payment", "border-white/20 text-[#CBD5E1]"],
  deposit_paid: ["Deposit paid", "border-amber-300/40 bg-amber-300/10 text-amber-200"],
  paid_in_full: ["Paid in full", "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"],
  cancelled: ["Cancelled", "border-white/15 bg-white/5 text-[#A1A1AA]"],
};

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const [label, tone] = STATUS[status];
  return <span className={cx("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", tone)}>{label}</span>;
}

export function CalendarButtons({ calendar }: { calendar: NonNullable<OrderView["calendar"]> }) {
  const links = calendarLinks(calendar.event, calendar.icsUrl);
  const ext = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Add to calendar">
      <span className="mr-1 text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Add to calendar</span>
      <a className={smallButton} href={links.google} {...ext}>Google</a>
      <a className={smallButton} href={links.apple}>Apple</a>
      <span className="inline-flex items-center">
        <a className={cx(smallButton, "rounded-r-none")} href={links.outlook} {...ext}>Outlook</a>
        <a className={cx(smallButton, "rounded-l-none border-l-0")} href={links.outlookIcs} aria-label="Outlook desktop .ics file">.ics</a>
      </span>
      <a className={smallButton} href={links.other}>Yahoo / Other (.ics)</a>
    </div>
  );
}

export function seekMedia(ref: RefObject<HTMLMediaElement | null>, seconds: number) {
  const media = ref.current;
  if (!media) return;
  media.currentTime = seconds;
  media.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function NoteList({
  notes,
  onSeek,
  onResolve,
  onDelete,
}: {
  notes: RevisionNote[];
  onSeek?: (seconds: number) => void;
  onResolve?: (note: RevisionNote) => void;
  onDelete?: (note: RevisionNote) => void;
}) {
  if (!notes.length) return <p className="text-sm text-[#A1A1AA]">No revision notes yet.</p>;
  const sorted = [...notes].sort((a, b) => a.timestampSeconds - b.timestampSeconds);
  return (
    <ul className="space-y-2">
      {sorted.map((note) => (
        <li key={note.id} className="flex flex-wrap items-start gap-2 rounded-xl border border-white/10 bg-black/25 p-3 text-sm">
          <button
            type="button"
            disabled={!onSeek}
            onClick={() => onSeek?.(note.timestampSeconds)}
            aria-label={`Jump to ${formatTimestamp(note.timestampSeconds)}`}
            className="rounded-md bg-[#E11D2E]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#FF8FA3] enabled:hover:bg-[#E11D2E]/30"
          >
            {formatTimestamp(note.timestampSeconds)}
          </button>
          <div className="min-w-0 flex-1 basis-40">
            <p className={cx("break-words whitespace-pre-wrap", note.resolved ? "text-[#A1A1AA]" : "text-white")}>{note.text}</p>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              {note.authorRole === "admin" ? "Studio" : note.authorName}
              {note.round ? ` · Round ${note.round}` : ""}
            </p>
          </div>
          <span
            className={cx(
              "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
              !note.submitted ? "border-white/20 text-[#CBD5E1]" : note.resolved ? "border-emerald-400/40 text-emerald-200" : "border-amber-300/40 text-amber-200",
            )}
          >
            {!note.submitted ? "Draft" : note.resolved ? "Resolved" : "Open"}
          </span>
          {onResolve ? (
            <button type="button" className="text-xs font-semibold text-white underline underline-offset-2" onClick={() => onResolve(note)}>
              {note.resolved ? "Reopen" : "Resolve"}
            </button>
          ) : null}
          {onDelete && !note.submitted && note.authorRole === "client" ? (
            <button type="button" className="text-xs text-[#A1A1AA] underline underline-offset-2" onClick={() => onDelete(note)}>
              Remove
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function NoteComposer({
  id,
  mediaRef,
  busy,
  label = "Add Note at Current Time",
  placeholder = "What should change here?",
  onAdd,
}: {
  id: string;
  mediaRef: RefObject<HTMLMediaElement | null>;
  busy: boolean;
  label?: string;
  placeholder?: string;
  onAdd: (text: string, seconds: number) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [stamp, setStamp] = useState("");
  const [error, setError] = useState("");

  async function add() {
    setError("");
    if (!text.trim()) return setError("Write a note first.");
    const seconds = stamp.trim() ? parseTimestamp(stamp) : Math.floor(mediaRef.current?.currentTime ?? 0);
    if (seconds == null) return setError("Use MM:SS or HH:MM:SS.");
    if (await onAdd(text.trim(), seconds)) {
      setText("");
      setStamp("");
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={`${id}-note`}
          aria-label="Revision note"
          className={cx(inputClass, "sm:flex-1")}
          value={text}
          maxLength={2000}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
        />
        <input
          aria-label="Timestamp (optional)"
          className={cx(inputClass, "sm:w-32")}
          value={stamp}
          placeholder="MM:SS"
          onChange={(e) => setStamp(e.target.value)}
        />
        <button type="button" className={cx(primaryButton, "shrink-0")} disabled={busy} onClick={() => void add()}>
          {label}
        </button>
      </div>
      <p className={cx("mt-1.5 text-xs", error ? "text-[#FF8FA3]" : "text-[#A1A1AA]")} role={error ? "alert" : undefined}>
        {error || "Leave the time blank to use the current playback position, or type MM:SS / HH:MM:SS."}
      </p>
    </div>
  );
}

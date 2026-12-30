"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { cx } from "@/lib/format";
import { formatSlotTime, zonedDate, zonedTime } from "@/lib/studio/calendar";
import { putFile, studioFetch, usd } from "@/lib/studio/client";
import { MEETING_PLATFORMS, RETENTION_DAYS, safeHttp } from "@/lib/studio/config";
import type { AdminOrderView } from "@/lib/studio/types";
import { CalendarButtons, NoteComposer, NoteList, PaymentBadge, seekMedia } from "@/components/studio/shared";
import {
  Check,
  ConfirmButton,
  dangerButton,
  dayLabel,
  FilePicker,
  Grid,
  inset,
  Loading,
  muted,
  Notice,
  Pill,
  Progress,
  same,
  saveButton,
  SaveRow,
  SelectInput,
  smallButton,
  stamp,
  StatusLine,
  TextArea,
  TextInput,
  useAction,
  useResource,
} from "@/components/admin/studio/studio-admin-ui";

type Kind = "preview" | "final";
type Result = { order: AdminOrderView; message: string };
type Act = (body: Record<string, unknown>) => Promise<string>;

const AUDIO = ".mp3,.wav,.m4a,.aac,.ogg,.flac,.aif,.aiff";
const ACCEPT: Record<Kind, string> = {
  preview: `${AUDIO},.mp4,.m4v,.mov,.webm`,
  final: `${AUDIO},.mp4,.m4v,.mov,.webm,.zip,.rar,.7z,.pdf`,
};

const orderUrl = (id: string) => `/api/admin/studio/orders/${encodeURIComponent(id)}`;
const isPaid = (order: AdminOrderView) => order.paymentStatus === "deposit_paid" || order.paymentStatus === "paid_in_full";

export function StudioOrderAdmin({ orderId, onChanged }: { orderId: string; onChanged?: (order: AdminOrderView) => void }) {
  const { data, error, reload, setData } = useResource<{ order: AdminOrderView | null }>(orderUrl(orderId));

  if (!data) return <Loading error={error} label="studio booking" onRetry={() => void reload()} />;
  if (!data.order) return <p className="text-xs text-[#A1A1AA]">Legacy booking. Studio payment, delivery, and scheduling tools are not available for it.</p>;

  const act: Act = async (body) => {
    const result = await studioFetch<Result>(orderUrl(orderId), { body });
    setData({ order: result.order });
    onChanged?.(result.order);
    return result.message;
  };

  return <OrderDetail order={data.order} act={act} />;
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={cx(inset, "space-y-3")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-display text-base font-semibold text-white">{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3 text-sm", strong ? "font-semibold text-white" : "text-[#D4D4D8]")}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm break-words text-white">{children}</dd>
    </div>
  );
}

function OrderDetail({ order, act }: { order: AdminOrderView; act: Act }) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const receipts = [
    { href: safeHttp(order.receiptUrl), label: "Stripe receipt" },
    { href: safeHttp(order.balanceReceiptUrl), label: "Balance receipt" },
  ].filter((r) => r.href);

  return (
    <div className="min-w-0 space-y-4">
      <Block title="Payment" aside={<PaymentBadge status={order.paymentStatus} />}>
        <p className="text-sm break-words text-[#D4D4D8]">
          {order.projectTitle} · {order.packageName}
          <span className="block text-xs text-[#A1A1AA]">
            {order.clientName || "Client"} · {order.clientEmail} · Booked {stamp(order.createdAt)}
          </span>
        </p>
        {order.paymentStatus === "cancelled" ? <Notice tone="warn">This booking is cancelled. Reason: {order.cancelReason || "Not given"}</Notice> : null}
        <dl className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          {[
            ["Total", order.totalCents],
            ["Paid", order.paidCents],
            ["Balance due", order.balanceCents],
          ].map(([label, cents]) => (
            <div key={label} className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
              <dt className="text-xs text-[#A1A1AA]">{label}</dt>
              <dd className="font-display text-lg font-semibold text-white tabular-nums">{usd(Number(cents))}</dd>
            </div>
          ))}
        </dl>
        <dl className="space-y-1.5">
          {order.lineItems.map((item, i) => (
            <Row key={i} label={item.label} value={usd(item.amountCents)} />
          ))}
          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <Row label="Subtotal" value={usd(order.subtotalCents)} />
            {order.discountCents > 0 || order.promoCode ? (
              <Row label={`Discount${order.promoCode ? ` (${order.promoCode})` : ""}`} value={`−${usd(order.discountCents)}`} />
            ) : null}
            <Row label="Total" value={usd(order.totalCents)} strong />
          </div>
        </dl>
        <p className="text-xs text-[#A1A1AA]">
          {[order.paymentOption === "full" ? "Chose pay in full" : "Chose 50% deposit", order.turnaround, order.revisionsLabel].filter(Boolean).join(" · ")}
        </p>
        {receipts.length ? (
          <div className="flex flex-wrap gap-2">
            {receipts.map((r) => (
              <a key={r.label} href={r.href} target="_blank" rel="noopener noreferrer" className={smallButton}>
                {r.label}
              </a>
            ))}
          </div>
        ) : null}
      </Block>

      <Delivery order={order} act={act} mediaRef={mediaRef} />
      <Session order={order} act={act} />
      <Notes order={order} act={act} mediaRef={mediaRef} />
      <Agreement order={order} />
      {order.paymentStatus !== "cancelled" ? <Cancel order={order} act={act} /> : null}
    </div>
  );
}

/* ---------- Delivery ---------- */

function UploadSlot({
  order,
  kind,
  act,
  onAttached,
  children,
}: {
  order: AdminOrderView;
  kind: Kind;
  act: Act;
  onAttached?: () => void;
  children?: ReactNode;
}) {
  const action = useAction();
  const [upload, setUpload] = useState<{ name: string; pct: number; phase: string } | null>(null);
  const label = kind === "preview" ? "Preview File (Client Can Stream)" : "Final Deliverable (Locked Until Paid)";
  const url = kind === "preview" ? order.adminPreviewUrl : order.adminFinalUrl;
  const name = (kind === "preview" ? order.previewName : order.finalName) || (url ? "Attached file" : "");

  function send(file: File) {
    void action.run(async () => {
      setUpload({ name: file.name, pct: 0, phase: "Preparing" });
      try {
        const target = await studioFetch<{ key: string; uploadUrl: string; contentType: string }>(orderUrl(order.id), {
          body: { action: "upload", kind, filename: file.name, size: file.size },
        });
        setUpload({ name: file.name, pct: 0, phase: "Uploading" });
        await putFile(target.uploadUrl, file, target.contentType, (pct) => setUpload({ name: file.name, pct, phase: "Uploading" }));
        setUpload({ name: file.name, pct: 100, phase: "Attaching" });
        const message = await act({ action: "attach", kind, key: target.key, filename: file.name });
        onAttached?.();
        return message;
      } finally {
        setUpload(null);
      }
    });
  }

  return (
    <div role="group" aria-label={label} className="min-w-0 space-y-3 rounded-xl border border-dashed border-white/15 p-3">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="mt-1 text-xs break-all text-[#A1A1AA]">{name || "No file uploaded yet."}</p>
      </div>
      {children}
      {upload ? <Progress value={upload.pct} label={`${upload.phase} ${upload.name}`} /> : null}
      <div className="flex flex-wrap gap-2">
        <FilePicker
          label={`${url ? "Replace" : "Upload"} ${label}`}
          text={url ? "Replace" : "Upload file"}
          accept={ACCEPT[kind]}
          disabled={action.busy}
          onFile={send}
        />
        {kind === "final" && url ? (
          <a href={url} className={smallButton}>
            Download (admin)
          </a>
        ) : null}
        {url ? <ConfirmButton label="Remove" confirmLabel="Confirm remove" disabled={action.busy} onConfirm={() => void action.run(() => act({ action: "detach", kind }))} /> : null}
      </div>
      <StatusLine status={action.status} />
    </div>
  );
}

function MailAction({ label, sentAt, disabled, onSend, primary }: { label: string; sentAt?: string | null; disabled: boolean; onSend: () => void; primary?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <button type="button" className={primary ? saveButton : smallButton} disabled={disabled} onClick={onSend}>
        {label}
      </button>
      {sentAt !== undefined ? <span className="text-xs text-[#A1A1AA]">{sentAt ? `Sent ${stamp(sentAt)}` : "Not sent yet"}</span> : null}
    </div>
  );
}

function Delivery({ order, act, mediaRef }: { order: AdminOrderView; act: Act; mediaRef: RefObject<HTMLMediaElement | null> }) {
  const action = useAction();
  // The preview URL is stable, so a replaced file needs a fresh element and URL.
  const [version, setVersion] = useState(0);
  const src = order.adminPreviewUrl ? `${order.adminPreviewUrl}${version ? `&v=${version}` : ""}` : "";
  const setMedia = (el: HTMLMediaElement | null) => {
    mediaRef.current = el;
  };
  const send = (name: string) => void action.run(() => act({ action: name }));
  const paid = isPaid(order);
  const history = [
    order.paymentStatus !== "deposit_paid" && order.balanceLinkSentAt ? `Balance link sent ${stamp(order.balanceLinkSentAt)}` : "",
    order.paymentStatus !== "deposit_paid" && order.balanceReminderSentAt ? `Balance reminder sent ${stamp(order.balanceReminderSentAt)}` : "",
    !(order.paymentStatus === "paid_in_full" && order.adminFinalUrl) && order.finalEmailSentAt ? `Final files emailed ${stamp(order.finalEmailSentAt)}` : "",
  ].filter(Boolean);

  return (
    <Block title="Delivery">
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <UploadSlot order={order} kind="preview" act={act} onAttached={() => setVersion((v) => v + 1)}>
          {src ? (
            order.preview?.kind === "video" ? (
              <video key={src} ref={setMedia} src={src} controls playsInline preload="metadata" aria-label="Preview video" className="max-h-80 w-full rounded-lg bg-black" />
            ) : (
              <audio key={src} ref={setMedia} src={src} controls preload="metadata" aria-label="Preview audio" className="w-full min-w-0" />
            )
          ) : null}
        </UploadSlot>
        <UploadSlot order={order} kind="final" act={act}>
          <Pill tone={order.paymentStatus === "paid_in_full" ? "ok" : "warn"}>
            {order.paymentStatus === "paid_in_full" ? "Unlocked for client" : "Locked for client"}
          </Pill>
        </UploadSlot>
      </div>

      <p className="text-xs leading-5 text-[#A1A1AA]">
        Final files stay locked for the client until the booking is paid in full. Files are kept for {RETENTION_DAYS} days after full payment
        {order.retentionUntil ? ` (until ${stamp(order.retentionUntil)})` : ""}. Deleting them from R2 after {RETENTION_DAYS} days is manual, and removing a
        file here only detaches it from the booking.
      </p>

      {paid ? (
        <div className="flex flex-wrap items-start gap-3">
          {order.paymentStatus === "deposit_paid" ? (
            <>
              <MailAction primary label="Send Final Balance Link" sentAt={order.balanceLinkSentAt} disabled={action.busy} onSend={() => send("balance")} />
              <MailAction label="Send Balance Reminder" sentAt={order.balanceReminderSentAt} disabled={action.busy} onSend={() => send("reminder")} />
            </>
          ) : null}
          {order.paymentStatus === "paid_in_full" && order.adminFinalUrl ? (
            <MailAction primary label="Email Final Files" sentAt={order.finalEmailSentAt} disabled={action.busy} onSend={() => send("notify-final")} />
          ) : null}
          <div className="flex min-w-0 flex-col items-start gap-1">
            <MailAction label="Email Preview Ready" disabled={action.busy || !order.adminPreviewUrl} onSend={() => send("notify-preview")} />
            {!order.adminPreviewUrl ? <span className="text-xs text-[#A1A1AA]">Upload a preview first</span> : null}
          </div>
        </div>
      ) : (
        <p className={muted}>Client emails are available once the booking is paid.</p>
      )}
      {history.length ? <p className="text-xs text-[#A1A1AA]">{history.join(" · ")}</p> : null}
      <StatusLine status={action.status} />
    </Block>
  );
}

/* ---------- Session ---------- */

function sessionDraft(order: AdminOrderView) {
  const ms = order.sessionStart ? Date.parse(order.sessionStart) : NaN;
  return {
    date: Number.isFinite(ms) ? zonedDate(ms) : "",
    time: Number.isFinite(ms) ? zonedTime(ms) : "",
    meetingNeeded: order.meetingNeeded,
    meetingPlatform: order.meetingPlatform ?? "",
    meetingUrl: order.meetingUrl ?? "",
  };
}

function Session({ order, act }: { order: AdminOrderView; act: Act }) {
  const saved = sessionDraft(order);
  const [edits, setEdits] = useState<Partial<typeof saved>>({});
  const [notify, setNotify] = useState(true);
  const action = useAction();
  const invite = useAction();
  const draft = { ...saved, ...edits };
  const dirty = !same(draft, saved);
  const set = (patch: Partial<typeof saved>) => setEdits((d) => ({ ...d, ...patch }));
  const link = safeHttp(order.meetingUrl);

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      if (Boolean(draft.date) !== Boolean(draft.time)) throw new Error("Pick both a date and a time.");
      if (saved.date && !draft.date) throw new Error("A scheduled session can be moved but not cleared. Pick a new date and time.");
      const meetingUrl = draft.meetingNeeded ? draft.meetingUrl.trim() : "";
      if (meetingUrl && !safeHttp(meetingUrl)) throw new Error("Meeting link must start with https://.");
      const next = { ...draft, meetingPlatform: draft.meetingNeeded ? draft.meetingPlatform : "", meetingUrl };
      const message = await act({ action: "schedule", ...next, notify });
      setEdits({});
      return message;
    });
  }

  return (
    <Block title="Session & meeting">
      {order.scheduleConflict ? (
        <Notice tone="warn">
          <strong>Scheduling conflict.</strong> The time the client picked could not be reserved. Choose a new date and time and let the client know.
        </Notice>
      ) : null}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label="Scheduled">
          {order.sessionStart ? `${stamp(order.sessionStart)}${order.sessionEnd ? ` – ${formatSlotTime(order.sessionEnd)}` : ""}` : "Not scheduled"}
        </Fact>
        <Fact label="Desired date">{dayLabel(order.desiredDate) || "None given"}</Fact>
        <Fact label="Meeting">
          {order.meetingNeeded ? (
            <>
              {order.meetingPlatform || "Platform not chosen"}
              {link ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className="block break-all text-[#FF8FA3] underline underline-offset-2">
                  {link}
                </a>
              ) : (
                <span className="block text-xs text-[#A1A1AA]">No link yet</span>
              )}
            </>
          ) : (
            "No call requested"
          )}
        </Fact>
        <Fact label="Client's note">
          <span className="whitespace-pre-wrap">{order.meetingNote || "No note"}</span>
        </Fact>
      </dl>

      {isPaid(order) ? (
        <>
          <form onSubmit={submit} noValidate className="space-y-3 border-t border-white/10 pt-3">
            <Grid>
              <TextInput label="Session date (ET)" type="date" value={draft.date} onChange={(date) => set({ date })} />
              <TextInput label="Start time (ET)" type="time" value={draft.time} onChange={(time) => set({ time })} />
            </Grid>
            <p className="text-xs text-[#A1A1AA]">Times are Eastern Time (America/New_York).</p>
            {!draft.date && order.desiredDate ? (
              <button type="button" className={smallButton} onClick={() => set({ date: order.desiredDate ?? "" })}>
                Use desired date
              </button>
            ) : null}
            <Check label="Meeting needed" checked={draft.meetingNeeded} onChange={(meetingNeeded) => set({ meetingNeeded })} />
            {draft.meetingNeeded ? (
              <Grid>
                <SelectInput
                  label="Platform"
                  value={draft.meetingPlatform}
                  onChange={(meetingPlatform) => set({ meetingPlatform })}
                  options={[{ value: "", label: "Choose a platform" }, ...MEETING_PLATFORMS.map((p) => ({ value: p, label: p }))]}
                />
                <TextInput label="Meeting URL" type="url" placeholder="https://" maxLength={1000} value={draft.meetingUrl} onChange={(meetingUrl) => set({ meetingUrl })} />
              </Grid>
            ) : null}
            <Check label="Email the updated invite to the client" checked={notify} onChange={setNotify} />
            <SaveRow action={action} label="Save session" disabled={!dirty}>
              {dirty ? (
                <button type="button" className={smallButton} onClick={() => setEdits({})}>
                  Discard
                </button>
              ) : null}
            </SaveRow>
          </form>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={smallButton} disabled={invite.busy || dirty} onClick={() => void invite.run(() => act({ action: "invite" }))}>
              {invite.busy ? "Sending…" : "Resend Updated Invite"}
            </button>
            {dirty ? <span className="text-xs text-[#A1A1AA]">Save your changes first.</span> : null}
            <StatusLine status={invite.status} />
          </div>
          {order.calendar ? <CalendarButtons calendar={order.calendar} /> : null}
        </>
      ) : (
        <p className={muted}>Only paid bookings can be scheduled.</p>
      )}
    </Block>
  );
}

/* ---------- Notes ---------- */

function Notes({ order, act, mediaRef }: { order: AdminOrderView; act: Act; mediaRef: RefObject<HTMLMediaElement | null> }) {
  const id = useId();
  const action = useAction();
  const notes = order.notes.filter((n) => n.submitted || n.authorRole === "admin");
  const drafts = order.notes.length - notes.length;
  const over = order.revisionRounds > order.revisionsIncluded;

  return (
    <Block
      title="Revision notes"
      aside={
        <Pill tone={over ? "warn" : "muted"}>
          {order.revisionRounds} of {order.revisionsIncluded} rounds used
        </Pill>
      }
    >
      {over ? (
        <Notice tone="warn">
          The client has used more rounds than included.{order.extraRevisionCents > 0 ? ` Extra revisions are ${usd(order.extraRevisionCents)} each.` : ""}
        </Notice>
      ) : null}
      <NoteList
        notes={notes}
        onSeek={order.adminPreviewUrl ? (s) => seekMedia(mediaRef, s) : undefined}
        onResolve={(note) => void action.run(() => act({ action: "resolve", noteId: note.id, resolved: !note.resolved }).then(() => ""))}
      />
      {drafts ? (
        <p className="text-xs text-[#A1A1AA]">
          The client has {drafts} unsent {drafts === 1 ? "note" : "notes"}. They appear here once submitted.
        </p>
      ) : null}
      {order.adminPreviewUrl ? null : <p className="text-xs text-[#A1A1AA]">Upload a preview to jump to note timestamps.</p>}
      <NoteComposer
        id={id}
        mediaRef={mediaRef}
        busy={action.busy}
        label="Post Reply"
        placeholder="Reply to the client"
        onAdd={(text, timestampSeconds) => action.run(() => act({ action: "note", text, timestampSeconds }))}
      />
      <StatusLine status={action.status} />
    </Block>
  );
}

/* ---------- Agreement & client link ---------- */

function Agreement({ order }: { order: AdminOrderView }) {
  const action = useAction();
  const a = order.agreement;
  return (
    <Block title="Agreement & client link">
      {a ? (
        <>
          <p className="text-sm font-semibold break-words text-white">{a.title}</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Fact label="Version">{a.version}</Fact>
            <Fact label="Signed by">
              {a.name}
              <span className="block text-xs break-all text-[#A1A1AA]">{a.email}</span>
            </Fact>
            <Fact label="Signed at">{stamp(a.acceptedAt)}</Fact>
          </dl>
          <dl>
            <Fact label="SHA-256 hash">
              <code className="font-mono text-xs break-all text-[#D4D4D8]">{a.hash}</code>
            </Fact>
          </dl>
        </>
      ) : (
        <p className={muted}>No signed agreement on file.</p>
      )}
      <div className="space-y-2 border-t border-white/10 pt-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={smallButton}
            onClick={() =>
              void action.run(async () => {
                try {
                  await navigator.clipboard.writeText(order.clientUrl);
                } catch {
                  throw new Error(`Could not copy. Link: ${order.clientUrl}`);
                }
                return "Client link copied.";
              })
            }
          >
            Copy client link
          </button>
          <a href={order.clientUrl} target="_blank" rel="noopener noreferrer" className={smallButton}>
            Open client page
          </a>
        </div>
        <p className="text-xs text-[#A1A1AA]">Anyone with this link can open the booking. Share it only with the client.</p>
        <StatusLine status={action.status} />
      </div>
    </Block>
  );
}

/* ---------- Cancel ---------- */

function Cancel({ order, act }: { order: AdminOrderView; act: Act }) {
  const [step, setStep] = useState<"closed" | "reason" | "confirm">("closed");
  const [reason, setReason] = useState("");
  const action = useAction();
  const effects = `Cancelling frees the time slot, ${isPaid(order) ? "emails the client this reason," : "closes any open checkout (unpaid clients are not emailed),"} and does not issue a refund.`;

  function close() {
    setStep("closed");
    setReason("");
    action.setStatus(null);
  }

  return (
    <Block title="Cancel booking">
      <p className={muted}>{effects}</p>
      {step === "closed" ? (
        <button type="button" className={dangerButton} onClick={() => setStep("reason")}>
          Cancel booking
        </button>
      ) : step === "reason" ? (
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) return action.setStatus({ tone: "error", text: "Add a cancellation reason." });
            action.setStatus(null);
            setStep("confirm");
          }}
        >
          <TextArea label="Cancellation reason (required)" required maxLength={500} value={reason} onChange={setReason} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={dangerButton}>
              Continue
            </button>
            <button type="button" className={smallButton} onClick={close}>
              Keep booking
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3" role="group" aria-label="Confirm cancellation">
          <Notice tone="warn">
            <strong>Cancel “{order.projectTitle}” for good?</strong> This cannot be undone.
            <span className="mt-1 block whitespace-pre-wrap">Reason: {reason.trim()}</span>
          </Notice>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={dangerButton} disabled={action.busy} onClick={() => void action.run(() => act({ action: "cancel", reason: reason.trim() }))}>
              {action.busy ? "Cancelling…" : "Yes, cancel booking"}
            </button>
            <button type="button" className={smallButton} disabled={action.busy} onClick={() => setStep("reason")}>
              Back
            </button>
          </div>
        </div>
      )}
      <StatusLine status={action.status} />
    </Block>
  );
}

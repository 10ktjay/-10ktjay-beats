"use client";

import { useState, type FormEvent } from "react";
import { PACKAGES, STUDIO_EMAIL, packageById } from "@/lib/catalog";
import { cx, isEmail, isHttpUrl, money } from "@/lib/format";
import type { MixPackage } from "@/lib/types";
import { ABPlayer } from "@/components/ab-player";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

type Payment = "deposit" | "full";

export function ServicesStudio() {
  const [packageId, setPackageId] = useState<MixPackage["id"]>("stereo");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [rush, setRush] = useState(false);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [stemLink, setStemLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [payment, setPayment] = useState<Payment>("deposit");
  const [rightsCleared, setRightsCleared] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  const selected = packageById(packageId) ?? PACKAGES[0];
  const rushFee = rush ? selected.rush : 0;
  const total = selected.price + rushFee;
  const due = payment === "full" ? total : total / 2;
  const dateWarning = dateInsideWindow(date, selected.days, rush);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (name.trim().length < 2) return setError("Add the client name.");
    if (!isEmail(email)) return setError("Add a valid email.");
    if (title.trim().length < 2) return setError("Add a project title.");
    if (!date) return setError("Pick the date you want the master back.");
    if (reference.trim() && !isHttpUrl(reference)) return setError("Reference links need to start with http:// or https://.");
    const link = stemLink.trim();
    if (!file && !link) return setError("Upload stems or paste a Google Drive, Dropbox, or WeTransfer link.");
    if (link && !isHttpUrl(link)) return setError("The stem link needs to start with http:// or https://.");
    if (file && file.size > 30 * 1024 * 1024) {
      return setError("That file is over 30 MB. Send a Drive, Dropbox, or WeTransfer link instead.");
    }
    if (!rightsCleared) {
      return setError("Confirm you have cleared rights/agreements for the stems you are uploading.");
    }

    const body = new FormData();
    body.set("name", name.trim());
    body.set("email", email.trim());
    body.set("projectTitle", title.trim());
    body.set("packageId", selected.id);
    body.set("date", date);
    body.set("rush", rush ? "true" : "false");
    body.set("referenceUrl", reference.trim());
    body.set("notes", notes.trim());
    body.set("stemLink", link);
    body.set("payment", payment);
    body.set("rightsCleared", "true");
    if (file) body.set("stems", file);

    setPending(true);
    try {
      const response = await fetch("/api/bookings", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "The booking desk did not accept that. Try again.");
        return;
      }
      setSuccess(data.message ?? `Request received. Studio mail goes to ${STUDIO_EMAIL}.`);
    } catch {
      setError("Could not reach the booking desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Studio</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Mixing & Mastering</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Flat rates, rush options, and a 50% deposit or pay-in-full. Hear the difference before you book. Sessions are
        Pro Tools–ready — send 24-bit WAV stems when you can.
      </p>

      <div className="mt-6 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-lg font-semibold text-foreground">Prep checklist</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-secondary">
          <li>Export tracked-out stems or a stereo bounce as 24-bit WAV (48 kHz preferred) from Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, or Cubase.</li>
          <li>Name files clearly (Lead Vox, Adlibs, Kick, 808, etc.) and zip them, or share a Google Drive / Dropbox / WeTransfer link.</li>
          <li>Turnaround: Stereo Mastering 2 days (+$35 rush), Vocal Mix & Master 4 days (+$50 rush), Full Stem Mix & Master 7 days (+$75 rush).</li>
          <li>Finished masters return as downloadable WAV from Your studio → Submissions once the booking is Delivered.</li>
        </ul>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <ABPlayer />
        <div className="border border-line bg-panel">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Packages</h2>
          </div>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs text-muted uppercase">
                <th className="px-4 py-2 font-semibold">Service</th>
                <th className="px-4 py-2 font-semibold">Turnaround</th>
                <th className="px-4 py-2 font-semibold text-right">Price</th>
              </tr>
            </thead>
            <tbody>
              {PACKAGES.map((item) => {
                const active = item.id === selected.id;
                return (
                  <tr
                    key={item.id}
                    className={cx("border-b border-line-soft last:border-b-0", active ? "bg-row-hover" : "hover:bg-row-hover")}
                  >
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setPackageId(item.id)} className="text-left">
                        <span className={cx("block font-semibold", active ? "text-gold" : "text-foreground")}>{item.name}</span>
                        <span className="mt-0.5 block text-xs text-muted">{item.includes.join(" · ")}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-secondary">
                      {item.days} days
                      <span className="block text-xs text-muted">rush +{money(item.rush)}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-gold">{money(item.price)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-6 border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-xl font-semibold text-foreground">Book a session</h2>
        <p className="mt-1 text-sm text-muted">
          Submissions post to /api/bookings. When Resend is connected, a notice goes to {STUDIO_EMAIL}.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Client name" htmlFor="client-name">
            <input id="client-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className={inputClass} />
          </Field>
          <Field label="Email" htmlFor="client-email">
            <input id="client-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className={inputClass} />
          </Field>
          <Field label="Project title" htmlFor="project-title">
            <input id="project-title" value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Package" htmlFor="package-select">
            <select
              id="package-select"
              value={packageId}
              onChange={(event) => setPackageId(event.target.value as MixPackage["id"])}
              className={inputClass}
            >
              {PACKAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {money(item.price)} · {item.days} days
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desired date" htmlFor="desired-date" hint="The date you want the master back.">
            <input id="desired-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Reference track URL" htmlFor="reference-url" hint="Optional.">
            <input
              id="reference-url"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="https://"
              className={inputClass}
            />
          </Field>
        </div>

        <label className="mt-4 flex items-start gap-3 text-sm text-secondary">
          <input type="checkbox" checked={rush} onChange={(event) => setRush(event.target.checked)} className="mt-1 h-4 w-4 accent-gold" />
          <span>
            Rush this project. Adds {money(selected.rush)} on top of {selected.name}. Standard turnaround is {selected.days}{" "}
            days.
          </span>
        </label>
        {dateWarning ? <p className="mt-3 text-sm text-gold">{dateWarning}</p> : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Mix notes" htmlFor="mix-notes">
            <textarea
              id="mix-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              className={inputClass}
            />
          </Field>
          <div className="space-y-4">
            <Field
              label="Stem upload"
              htmlFor="stem-upload"
              hint="Prefer 24-bit WAV / ZIP from Pro Tools or your DAW. MP3, AIFF, and FLAC also accepted up to 30 MB."
            >
              <input
                id="stem-upload"
                type="file"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
              />
            </Field>
            <Field label="Or a Drive / Dropbox / WeTransfer link" htmlFor="stem-link">
              <input
                id="stem-link"
                value={stemLink}
                onChange={(event) => setStemLink(event.target.value)}
                placeholder="https://drive.google.com/..."
                className={inputClass}
              />
            </Field>
          </div>
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">Payment</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentCard
              active={payment === "deposit"}
              onClick={() => setPayment("deposit")}
              title="50% deposit"
              detail={`${money(due)} today, the rest when the master is delivered.`}
            />
            <PaymentCard
              active={payment === "full"}
              onClick={() => setPayment("full")}
              title="Pay in full"
              detail={`${money(total)} today.`}
            />
          </div>
        </fieldset>

        <label className="mt-5 flex items-start gap-3 border border-line bg-canvas p-3 text-sm leading-6 text-secondary">
          <input
            type="checkbox"
            checked={rightsCleared}
            onChange={(event) => setRightsCleared(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
            required
          />
          <span>
            I confirm I have cleared rights/agreements for the stems I&apos;m uploading and understand mixing/mastering
            does not include copyright or sample clearance.
          </span>
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="text-sm text-secondary">
            <div className="flex justify-between gap-6">
              <span>Total</span>
              <span className="font-semibold text-foreground">{money(total)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-6 font-semibold text-gold">
              <span>Due today</span>
              <span>{money(due)}</span>
            </div>
          </div>
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success) || !rightsCleared}>
            {pending ? "Sending request…" : `Checkout booking · ${money(due)} due`}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">
          Mixing packages check out through this booking form (deposit or pay in full) — they are not added to the beat
          lease cart. Stripe keys in .env turn the deposit into a real payment link when wired.
        </p>
        {error ? <div className="mt-3"><Banner tone="error">{error}</Banner></div> : null}
        {success ? <div className="mt-3"><Banner tone="ok">{success}</Banner></div> : null}
      </form>
    </div>
  );
}

function dateInsideWindow(date: string, turnaround: number, rush: boolean) {
  if (!date || rush) return "";
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (days < turnaround) {
    return `That date is inside the ${turnaround}-day window. Turn on rush if you need it sooner.`;
  }
  return "";
}

function PaymentCard({
  active,
  onClick,
  title,
  detail,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "rounded-md border p-4 text-left transition",
        active ? "border-gold bg-background" : "border-line bg-background hover:border-secondary",
      )}
    >
      <span className="block text-sm font-semibold text-foreground">{title}</span>
      <span className="mt-1 block text-sm text-secondary">{detail}</span>
    </button>
  );
}

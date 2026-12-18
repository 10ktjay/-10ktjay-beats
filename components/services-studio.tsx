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
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Studio services</p>
      <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        Mixing & Mastering
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-white/50 sm:text-base">
        Flat rates, a rush option, and a 50% deposit or pay-in-full. Hear the difference before you book.
      </p>

      <div className="mt-8">
        <ABPlayer />
      </div>

      <h2 className="mt-12 font-display text-2xl font-semibold text-foreground">Packages</h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {PACKAGES.map((item) => {
          const active = item.id === selected.id;
          const popular = item.id === "vocal";
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPackageId(item.id)}
              aria-pressed={active}
              className={cx(
                "relative rounded-2xl border p-5 text-left transition-all duration-200 active:scale-[0.98]",
                popular
                  ? "border-accent bg-accent/10 shadow-[0_0_36px_rgba(212,175,55,0.14)]"
                  : active
                    ? "border-accent/70 bg-accent/10"
                    : "border-white/[0.08] bg-white/[0.04] backdrop-blur-xl hover:border-white/25",
              )}
            >
              {popular ? (
                <span className="absolute top-4 right-4 rounded-full bg-accent px-2 py-1 text-[11px] font-bold tracking-wide text-ink uppercase">
                  Most Popular
                </span>
              ) : null}
              <p className="text-sm font-semibold text-foreground">{item.name}</p>
              <p className="mt-2 font-display text-3xl text-foreground">{money(item.price)}</p>
              <p className="mt-1 text-xs font-semibold tracking-wide text-accent uppercase">
                {item.days} days · rush +{money(item.rush)}
              </p>
              <p className="mt-3 text-sm leading-6 text-white/50">{item.summary}</p>
              <ul className="mt-3 space-y-1 text-sm text-white/40">
                {item.includes.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <form onSubmit={onSubmit} className="mt-12 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:p-6">
        <h2 className="font-display text-2xl font-semibold">Book a session</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Submissions post to /api/bookings. When Resend is connected, a notice goes to {STUDIO_EMAIL}.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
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
              value={selected.id}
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
          <Field label="Desired date" htmlFor="due-date" hint="The date you want the master back.">
            <input id="due-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Reference track URL" htmlFor="reference-url" hint="Optional. A song whose vocal tone or loudness you want in the ballpark.">
            <input id="reference-url" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="https://" className={inputClass} />
          </Field>
        </div>

        <label className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
          <input type="checkbox" checked={rush} onChange={(event) => setRush(event.target.checked)} className="mt-1 h-4 w-4 accent-accent" />
          <span>
            <span className="font-semibold">Rush this project</span>
            <span className="mt-1 block text-xs leading-5 text-muted">
              Adds {money(selected.rush)} on top of {selected.name}. Standard turnaround is {selected.days} days.
            </span>
          </span>
        </label>
        {dateWarning ? <p className="mt-3 text-sm text-amber">{dateWarning}</p> : null}

        <div className="mt-4">
          <Field label="Mix notes" htmlFor="mix-notes" hint="Optional. Tell us what should sit forward and what should stay back.">
            <textarea id="mix-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} className={inputClass} />
          </Field>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Field label="Stem upload" htmlFor="stem-file" hint="WAV, MP3, AIFF, FLAC, or ZIP up to 30 MB.">
            <input
              id="stem-file"
              type="file"
              accept=".wav,.mp3,.aif,.aiff,.flac,.zip,audio/*"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="block w-full text-sm text-white/50 file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
            />
            {file ? <p className="mt-2 text-xs text-muted">{file.name}</p> : null}
          </Field>
          <Field label="Or a Drive / Dropbox / WeTransfer link" htmlFor="stem-link">
            <input id="stem-link" value={stemLink} onChange={(event) => setStemLink(event.target.value)} placeholder="https://drive.google.com/..." className={inputClass} />
          </Field>
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-white/50">Payment</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentCard
              active={payment === "deposit"}
              onClick={() => setPayment("deposit")}
              title="50% deposit"
              detail={`${money(total / 2)} today, the rest when the master is delivered.`}
            />
            <PaymentCard
              active={payment === "full"}
              onClick={() => setPayment("full")}
              title="Pay in full"
              detail={`${money(total)} today.`}
            />
          </div>
        </fieldset>

        <dl className="mt-5 grid gap-2 rounded-xl border border-white/10 bg-black/30 p-4 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Package</dt>
            <dd>{money(selected.price)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Rush</dt>
            <dd>{money(rushFee)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Total</dt>
            <dd>{money(total)}</dd>
          </div>
          <div className="flex justify-between gap-3 font-semibold text-accent">
            <dt>Due today</dt>
            <dd>{money(due)}</dd>
          </div>
        </dl>

        <div className="mt-4 space-y-3">
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
            {pending ? "Sending request…" : `Book Now · ${money(due)} due`}
          </button>
          <p className="text-xs leading-5 text-muted">
            No card is charged in this local build. Stripe keys in .env.example turn the deposit into a real checkout.
          </p>
        </div>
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
        "rounded-xl border p-4 text-left transition-all duration-200 active:scale-[0.98]",
        active ? "border-accent bg-accent/10" : "border-white/[0.08] bg-black/30 hover:border-white/25",
      )}
    >
      <span className="block text-sm font-semibold text-foreground">{title}</span>
      <span className="mt-1 block text-sm text-white/50">{detail}</span>
    </button>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { isEmail } from "@/lib/format";
import {
  NEWSLETTER_ALREADY_LOCKED,
  NEWSLETTER_LOCK_CTA,
  NEWSLETTER_LOCKED_CONFIRMATION,
} from "@/lib/newsletter-lock";
import { Banner, primaryButton } from "@/components/ui";

type Props = {
  inputId?: string;
  onLocked?: (message: string, alreadyLockedIn: boolean) => void;
};

export function NewsletterLockForm({ inputId = "newsletter-lock-email", onLocked }: Props) {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (!isEmail(email)) {
      setError("Enter a valid email.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/newsletter/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        alreadyLockedIn?: boolean;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not lock you in. Try again.");
        return;
      }
      const message = data.alreadyLockedIn
        ? NEWSLETTER_ALREADY_LOCKED
        : (data.message ?? NEWSLETTER_LOCKED_CONFIRMATION);
      setNote(message);
      setDone(true);
      onLocked?.(message, Boolean(data.alreadyLockedIn));
    } catch {
      setError("Could not reach the list. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (done && note) {
    return (
      <div className="space-y-3">
        <Banner tone="ok">{note}</Banner>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <label htmlFor={inputId} className="sr-only">
        Email address
      </label>
      <input
        id={inputId}
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="Email address"
        autoComplete="email"
        disabled={pending}
        className="input-control w-full rounded-full border border-white/12 bg-black/40 px-4 py-3 text-base text-white outline-none placeholder:text-muted focus:border-[#C81D48] sm:text-sm"
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      <button type="submit" className={primaryButton + " w-full"} disabled={pending}>
        {pending ? "Locking you in…" : NEWSLETTER_LOCK_CTA}
      </button>
    </form>
  );
}

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isEmail } from "@/lib/format";
import { useStudio } from "@/components/studio-provider";
import { Banner, inputClass, primaryButton } from "@/components/ui";

const STORAGE_KEY = "10ktjay-exit-offer";

export function ExitIntent() {
  const { cartOpen, licenseBeat } = useStudio();
  const blockedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    blockedRef.current = cartOpen || Boolean(licenseBeat);
  }, [cartOpen, licenseBeat]);

  useEffect(() => {
    if (window.sessionStorage.getItem(STORAGE_KEY)) return;
    const onLeave = (event: MouseEvent) => {
      if (event.clientY > 8 || blockedRef.current) return;
      window.sessionStorage.setItem(STORAGE_KEY, "1");
      setOpen(true);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => document.documentElement.removeEventListener("mouseleave", onLeave);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!isEmail(email)) {
      setError("Enter a valid email to claim the offer.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), offer: "free-untagged-or-discount" }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not save that email. Try again.");
        return;
      }
      setSuccess(data.message ?? "You are on the list.");
    } catch {
      setError("Could not reach the studio list. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/75" aria-label="Dismiss offer" onClick={() => setOpen(false)} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-accent/40 bg-background/95 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_25px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl"
      >
        <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">Before you bounce</p>
        <h2 id="exit-title" className="mt-2 font-display text-3xl font-semibold text-foreground">
          Free untagged beat or a discount code
        </h2>
        <p className="mt-2 text-sm leading-6 text-white/50">
          Leave your email and the studio will send one free untagged beat or a lease discount code.
        </p>
        <form onSubmit={onSubmit} className="mt-5 space-y-3">
          <label htmlFor="exit-email" className="sr-only">
            Email
          </label>
          <input
            id="exit-email"
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
              {pending ? "Sending…" : "Send my offer"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="px-3 text-sm text-white/50 transition hover:text-foreground">
              No thanks
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

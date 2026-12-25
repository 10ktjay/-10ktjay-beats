"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isEmail } from "@/lib/format";
import { Portal } from "@/components/portal";
import { useStudio } from "@/components/studio-provider";
import { Banner, inputClass, primaryButton } from "@/components/ui";

const STORAGE_KEY = "10ktjay-exit-offer";
const OFFER_ID = "lease-20-percent";

export function ExitIntent() {
  const pathname = usePathname();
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
    if (pathname === "/newsletter") return;
    if (window.sessionStorage.getItem(STORAGE_KEY)) return;
    const onLeave = (event: MouseEvent) => {
      if (event.clientY > 8 || blockedRef.current) return;
      window.sessionStorage.setItem(STORAGE_KEY, "1");
      setOpen(true);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => document.documentElement.removeEventListener("mouseleave", onLeave);
  }, [pathname]);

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
      setError("Enter a valid email to claim the 20% code.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), offer: OFFER_ID }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not save that email. Try again.");
        return;
      }
      setSuccess(data.message ?? "Check your inbox for your 20% lease code.");
    } catch {
      setError("Could not reach the studio list. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  if (!open) return null;

  return (
    <Portal>
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/75" aria-label="Dismiss offer" onClick={() => setOpen(false)} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-title"
        className="panel-modal relative z-10 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg p-5"
      >
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Before you bounce</p>
        <h2 id="exit-title" className="mt-2 font-display text-2xl font-semibold text-foreground">
          Get 20% off your first lease
        </h2>
        <p className="mt-2 text-sm leading-6 text-secondary">
          Leave your email and the studio will send you a 20% discount code for your next beat lease.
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
              {pending ? "Sending…" : "Send my 20% code"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="px-3 text-sm text-secondary transition hover:text-foreground">
              No thanks
            </button>
          </div>
        </form>
      </div>
    </div>
    </Portal>
  );
}

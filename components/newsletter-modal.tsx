"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { isEmail } from "@/lib/format";
import { Banner, primaryButton } from "@/components/ui";
import { NewsletterLockForm } from "@/components/newsletter-lock-form";
import {
  NEWSLETTER_LOCK_HEADLINE,
  NEWSLETTER_LOCK_SUBCOPY,
} from "@/lib/newsletter-lock";
import { DEFAULT_SITE_SETTINGS } from "@/lib/site-cms";

const STORAGE_KEY = "10k-newsletter-dismissed";
const SIGNUP_CLOSED_KEY = "10k-newsletter-signup-closed";
const EXIT_KEY = "10ktjay-exit-offer";
const CREDIT_KEY = "10k-free-master-email";

export function NewsletterModal() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const signupRequested = pathname === "/" && searchParams.get("signup") === "true";
  const hideOnNewsletterPage = pathname === "/newsletter";

  const [open, setOpen] = useState(false);
  const [lockLatched, setLockLatched] = useState(false);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [title, setTitle] = useState(DEFAULT_SITE_SETTINGS.newsletter_title);
  const [body, setBody] = useState(DEFAULT_SITE_SETTINGS.newsletter_body);
  const [enabled, setEnabled] = useState(true);
  const [exitOffer, setExitOffer] = useState(false);

  if (signupRequested && !lockLatched) {
    setLockLatched(true);
  }

  const lockMode = signupRequested || lockLatched;

  useEffect(() => {
    let active = true;
    fetch("/api/site/content")
      .then((response) => response.json())
      .then((data: {
        ok?: boolean;
        settings?: { newsletter_title?: string; newsletter_body?: string };
        sections?: Array<{ id: string; is_visible?: boolean }>;
      }) => {
        if (!active || !data?.ok) return;
        if (data.settings?.newsletter_title) setTitle(data.settings.newsletter_title);
        if (data.settings?.newsletter_body) setBody(data.settings.newsletter_body);
        const section = data.sections?.find((row) => row.id === "newsletter");
        if (section && section.is_visible === false) setEnabled(false);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!signupRequested) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("signup");
    const query = next.toString();
    router.replace(query ? `/?${query}` : "/", { scroll: false });
  }, [signupRequested, searchParams, router]);

  useEffect(() => {
    if (!enabled || hideOnNewsletterPage || signupRequested || lockMode) return;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") return;
      if (window.sessionStorage.getItem(SIGNUP_CLOSED_KEY) === "1") return;
    } catch {
      /* ignore */
    }
    const timer = window.setTimeout(() => setOpen(true), 2200);
    return () => window.clearTimeout(timer);
  }, [enabled, hideOnNewsletterPage, signupRequested, lockMode]);

  useEffect(() => {
    if (!enabled || hideOnNewsletterPage || lockMode) return;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") return;
      if (window.sessionStorage.getItem(SIGNUP_CLOSED_KEY) === "1") return;
      if (window.sessionStorage.getItem(EXIT_KEY) === "1") return;
    } catch {
      /* ignore */
    }

    const openExit = () => {
      try {
        window.sessionStorage.setItem(EXIT_KEY, "1");
      } catch {
        /* ignore */
      }
      setExitOffer(true);
      setOpen(true);
    };

    const onLeave = (event: MouseEvent) => {
      if (event.clientY > 8) return;
      openExit();
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
    document.documentElement.addEventListener("mouseleave", onLeave);

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const mobileTimer = coarse ? window.setTimeout(openExit, 18000) : 0;
    return () => {
      document.documentElement.removeEventListener("mouseleave", onLeave);
      if (mobileTimer) window.clearTimeout(mobileTimer);
    };
  }, [enabled, hideOnNewsletterPage, lockMode]);

  function dismiss() {
    const wasLock = lockMode;
    setOpen(false);
    setExitOffer(false);
    setLockLatched(false);
    if (!wasLock) {
      try {
        window.localStorage.setItem(STORAGE_KEY, "1");
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      window.sessionStorage.setItem(SIGNUP_CLOSED_KEY, "1");
    } catch {
      /* ignore */
    }
  }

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
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          offer: exitOffer ? "instant-ai-master" : "new-drops-first",
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not subscribe. Try again.");
        return;
      }
      try {
        window.localStorage.setItem(CREDIT_KEY, email.trim().toLowerCase());
      } catch {
        /* ignore */
      }
      setNote(data.message ?? "You’re on the list. 1 free Instant AI Master is unlocked for this email.");
      window.setTimeout(dismiss, 1400);
    } catch {
      setError("Could not reach subscribe. Try again.");
    } finally {
      setPending(false);
    }
  }

  const visible = !hideOnNewsletterPage && (lockMode || (open && enabled));
  if (!visible) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Dismiss" onClick={dismiss} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="newsletter-title"
        className="panel-modal relative z-10 mx-auto w-full max-w-md overflow-hidden rounded-2xl p-5 sm:p-6"
      >
        <button
          type="button"
          onClick={dismiss}
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full border border-white/12 text-secondary transition hover:text-white"
          aria-label="Close"
        >
          ×
        </button>
        {lockMode ? (
          <>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#C81D48] uppercase">10K Underground</p>
            <h2 id="newsletter-title" className="mt-2 font-display text-2xl font-semibold text-white">
              {NEWSLETTER_LOCK_HEADLINE}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#D1D5DB]">{NEWSLETTER_LOCK_SUBCOPY}</p>
            <div className="mt-5">
              <NewsletterLockForm
                inputId="newsletter-signup-email"
                onLocked={() => {
                  window.setTimeout(dismiss, 1600);
                }}
              />
            </div>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#C81D48] uppercase">
              {exitOffer ? "Before you bounce" : "Stay in the loop"}
            </p>
            <h2 id="newsletter-title" className="mt-2 font-display text-2xl font-semibold text-white">
              {exitOffer ? "1 Free AI Master (Newsletter Perk)" : title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#D1D5DB]">
              {exitOffer
                ? "Join the list to unlock exactly 1 free Instant AI Master for this email. Automated loudness pass — human studio services stay on Book Me."
                : body}
            </p>

            <form onSubmit={onSubmit} className="mt-5 space-y-3">
              <div className="flex overflow-hidden rounded-full border border-white/12 bg-black/40 focus-within:border-[#C81D48]">
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Email address"
                  aria-label="Email address"
                  className="input-control min-w-0 flex-1 border-0 bg-transparent px-4 py-3 text-base text-white outline-none placeholder:text-muted sm:text-sm"
                  autoComplete="email"
                />
                <button
                  type="submit"
                  disabled={pending}
                  className="m-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] text-white shadow-[0_0_18px_rgba(158,16,50,0.4)] disabled:opacity-50"
                  aria-label="Subscribe"
                >
                  →
                </button>
              </div>
              {error ? <Banner tone="error">{error}</Banner> : null}
              {note ? <Banner tone="ok">{note}</Banner> : null}
              <button type="submit" className={primaryButton + " w-full"} disabled={pending}>
                {pending ? "Subscribing…" : "Subscribe"}
              </button>
            </form>
            <button type="button" onClick={dismiss} className="mt-3 w-full text-center text-xs text-muted hover:text-secondary">
              No thanks
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

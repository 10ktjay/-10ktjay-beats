"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BRAND_NAME, BRAND_TAGLINE, STUDIO_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";
import { NAV, SOCIALS } from "@/lib/catalog";
import { DISCORD_INVITE_URL, PATREON_URL } from "@/lib/community";
import { isEmail } from "@/lib/format";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { AmbientBedPill } from "@/components/ambient-bed-pill";
import { TipJarButton } from "@/components/tip-jar";
import { Banner, primaryButton } from "@/components/ui";

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/contact", label: "Contact" },
  { href: "/licensing", label: "Licensing" },
  { href: "/dmca", label: "DMCA" },
  { href: "/refund-policy", label: "Refund Policy" },
];

export function SiteFooter() {
  const { user, openAuth } = useAuth();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function onSubscribe(event: FormEvent) {
    event.preventDefault();
    setNote("");
    setError("");
    if (!isEmail(email)) {
      setError("Enter a valid email.");
      return;
    }
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), offer: "new-drops-first" }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not subscribe.");
        return;
      }
      setNote(data.message ?? "You are on the list.");
      setEmail("");
    } catch {
      setError("Could not reach the list.");
    }
  }

  return (
    <footer className="border-t border-white/[0.08] bg-[#07070b]/90 backdrop-blur-xl">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div>
          <BrandLogo
            variant="full"
            href="/"
            className="w-[11rem] sm:w-[13rem]"
            imgClassName="object-contain object-left"
          />
          <p className="mt-4 max-w-sm text-sm leading-6 text-secondary">{BRAND_TAGLINE}</p>
          <ul className="mt-4 space-y-2 text-sm text-secondary">
            <li>
              <Link href="/contact" className="hover:text-foreground">
                Contact
              </Link>
            </li>
            <li>
              <TipJarButton source="footer" className="hover:text-foreground" />
            </li>
            <li>
              <AmbientBedPill placement="footer" />
            </li>
            <li>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold hover:underline">
                {SUPPORT_EMAIL}
              </a>
            </li>
            <li>
              <a href={`mailto:${STUDIO_EMAIL}`} className="text-muted hover:text-foreground hover:underline">
                Bookings · {STUDIO_EMAIL}
              </a>
            </li>
          </ul>
          <ul className="mt-5 flex flex-wrap gap-2">
            {SOCIALS.map((social) => (
              <li key={social.label}>
                <a
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex rounded-full border border-white/12 bg-black/30 px-3 py-1.5 text-xs text-secondary transition hover:border-[#C81D48]/40 hover:text-foreground"
                >
                  {social.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Studio</p>
          <ul className="mt-3 space-y-2 text-sm text-secondary">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-foreground">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={PATREON_URL}
                target="_blank"
                rel="noreferrer"
                className="hover:text-foreground"
              >
                Join Patreon Free
              </a>
            </li>
            <li>
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noreferrer"
                className="hover:text-foreground"
              >
                Discord
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Account</p>
          <ul className="mt-3 space-y-2 text-sm text-secondary">
            {user ? (
              <>
                <li>
                  <Link href="/studio" className="hover:text-foreground">
                    Your studio
                  </Link>
                </li>
                <li>
                  <Link href="/studio?tab=orders" className="hover:text-foreground">
                    Order history
                  </Link>
                </li>
                <li>
                  <Link href="/account" className="hover:text-foreground">
                    Profile &amp; settings
                  </Link>
                </li>
              </>
            ) : (
              <>
                <li>
                  <button type="button" className="hover:text-foreground" onClick={() => openAuth("signin")}>
                    Sign in
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-foreground" onClick={() => openAuth("signup")}>
                    Create account
                  </button>
                </li>
              </>
            )}
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">New drops, first</p>
          <form onSubmit={onSubscribe} className="mt-3 space-y-2">
            <div className="flex gap-2">
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@email.com"
                className="input-control h-10 min-w-0 flex-1 rounded-full border border-white/12 bg-black/30 px-3 text-base outline-none focus:border-[#C81D48] sm:text-sm"
              />
              <button type="submit" className={cxPill}>
                Join
              </button>
            </div>
            {error ? <Banner tone="error">{error}</Banner> : null}
            {note ? <Banner tone="ok">{note}</Banner> : null}
          </form>
        </div>
      </div>

      <div className="border-t border-white/[0.08]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p>© 2026 {BRAND_NAME}. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {LEGAL.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-foreground">
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

const cxPill = `${primaryButton} h-10 px-4`;

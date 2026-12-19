"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BRAND_NAME, SOCIALS, STUDIO_EMAIL } from "@/lib/catalog";
import { isEmail } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { Banner, primaryButton } from "@/components/ui";

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/licensing", label: "Licensing" },
  { href: "/privacy", label: "Privacy" },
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
      const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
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
    <footer className="border-t border-line bg-panel">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-start gap-3">
            <Image
              src="/brand/10ktjay-logo.jpg"
              alt=""
              width={96}
              height={120}
              className="h-14 w-11 rounded-xl border border-line object-cover object-top"
            />
            <div>
              <p className="font-display text-lg font-semibold tracking-tight text-foreground">{BRAND_NAME}</p>
              <p className="mt-1 text-sm leading-6 text-muted">
                Untagged type beats, mixes, and live reactions from the underground desk.
              </p>
            </div>
          </div>
          <ul className="mt-4 flex flex-wrap gap-2">
            {SOCIALS.map((social) => (
              <li key={social.label}>
                <a
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex rounded-full border border-line bg-canvas px-3 py-1.5 text-xs text-secondary transition hover:text-foreground"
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
            <li><Link href="/" className="hover:text-foreground">Beats</Link></li>
            <li><Link href="/vault" className="hover:text-foreground">Vault</Link></li>
            <li><Link href="/services" className="hover:text-foreground">Mixing & Mastering</Link></li>
            <li><Link href="/react" className="hover:text-foreground">Listen & React</Link></li>
            <li><Link href="/qa" className="hover:text-foreground">Q&amp;A</Link></li>
            <li><Link href="/stories" className="hover:text-foreground">Stories</Link></li>
            <li><Link href="/members" className="hover:text-foreground">Memberships</Link></li>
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
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Help & Contact</p>
          <ul className="mt-3 space-y-2 text-sm text-secondary">
            <li><a href="#contact" className="hover:text-foreground">Contact Us</a></li>
            <li>
              <a href={`mailto:${STUDIO_EMAIL}`} className="text-gold hover:underline">
                {STUDIO_EMAIL}
              </a>
            </li>
          </ul>
          <form onSubmit={onSubscribe} className="mt-4 space-y-2">
            <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">New drops, first</p>
            <div className="flex gap-2">
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@email.com"
                className="h-10 min-w-0 flex-1 rounded-full border border-line bg-canvas px-3 text-sm outline-none focus:border-gold"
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

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-x-4 gap-y-2 px-4 py-4 text-sm text-muted">
          <a href="#contact" className="hover:text-foreground">Contact Us</a>
          {LEGAL.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}

const cxPill = `${primaryButton} h-10 px-4`;

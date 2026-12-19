"use client";

import { useState } from "react";
import Link from "next/link";
import { VAULT_FILES } from "@/lib/catalog";
import { ROYALTIES_GUIDE } from "@/lib/rights";
import { cx } from "@/lib/format";

export function VaultView() {
  const [unlocked, setUnlocked] = useState(false);
  const [openGuide, setOpenGuide] = useState<string | null>(ROYALTIES_GUIDE[0]?.id ?? null);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Members</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Member vault</h1>
      <p className="mt-2 text-sm text-secondary">
        Locked by default. Flip the preview to see what Insider and VIP downloads look like. This does not start a
        subscription.
      </p>

      <div className="mt-5 flex items-center justify-between gap-4 border border-line bg-panel px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-foreground">{unlocked ? "Previewing unlocked downloads" : "Vault locked"}</p>
          <p className="text-xs text-muted">Preview unlocked member downloads</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={unlocked}
          onClick={() => setUnlocked((value) => !value)}
          className={cx("relative h-7 w-12 shrink-0 rounded-full transition", unlocked ? "bg-gold" : "bg-line")}
        >
          <span
            className={cx(
              "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition",
              unlocked && "translate-x-5",
            )}
          />
          <span className="sr-only">Preview unlocked member downloads</span>
        </button>
      </div>

      <div className="relative mt-3">
        <ul className={cx("border border-line bg-panel", unlocked ? "" : "pointer-events-none blur-[2px] select-none")}>
          {VAULT_FILES.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3 last:border-b-0">
              <div>
                <p className="text-sm font-semibold text-foreground">{file.name}</p>
                <p className="text-xs text-muted">
                  {file.tier} · {file.detail}
                </p>
              </div>
              {unlocked ? (
                <a
                  href={file.href}
                  download
                  className="shrink-0 rounded-md bg-gold px-3 py-1.5 text-xs font-semibold text-ink transition hover:brightness-110"
                >
                  Download
                </a>
              ) : (
                <span className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs text-muted">Locked</span>
              )}
            </li>
          ))}
        </ul>
        {unlocked ? null : (
          <div className="absolute inset-0 grid place-items-center">
            <p className="rounded-md border border-line bg-background px-4 py-2 text-sm font-semibold text-foreground">
              Members only
            </p>
          </div>
        )}
      </div>

      <section className="mt-8 border border-line bg-panel">
        <div className="border-b border-line px-4 py-4">
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Royalties & Paperwork</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Know the money lanes</h2>
          <p className="mt-2 text-sm leading-6 text-secondary">
            A plain-English map of master vs. composition royalties, writer vs. publisher shares, and why split sheets
            should be locked before release.
          </p>
        </div>
        <div className="divide-y divide-line">
          {ROYALTIES_GUIDE.map((item) => {
            const open = openGuide === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left"
                  aria-expanded={open}
                  onClick={() => setOpenGuide(open ? null : item.id)}
                >
                  <span className="text-sm font-semibold text-foreground">{item.title}</span>
                  <span className="text-gold">{open ? "−" : "+"}</span>
                </button>
                {open ? <p className="px-4 pb-4 text-sm leading-6 text-secondary">{item.body}</p> : null}
              </div>
            );
          })}
        </div>
      </section>

      <Link href="/members" className="mt-6 inline-flex text-sm text-gold hover:underline">
        Back to memberships
      </Link>
    </div>
  );
}

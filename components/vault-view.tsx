"use client";

import { useState } from "react";
import Link from "next/link";
import { VAULT_FILES } from "@/lib/catalog";
import { cx } from "@/lib/format";

export function VaultView() {
  const [unlocked, setUnlocked] = useState(false);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Members</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">Member vault</h1>
      <p className="mt-4 text-sm leading-6 text-zinc-300">
        Locked by default. Flip the preview to see what Insider and VIP downloads look like. This does not start a
        subscription.
      </p>

      <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-surface px-4 py-3">
        <div>
          <p className="text-sm font-semibold">{unlocked ? "Previewing unlocked downloads" : "Vault locked"}</p>
          <p className="text-xs text-muted">Preview unlocked member downloads</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={unlocked}
          onClick={() => setUnlocked((value) => !value)}
          className={cx(
            "relative h-7 w-12 shrink-0 rounded-full transition duration-200",
            unlocked ? "bg-accent" : "bg-white/15",
          )}
        >
          <span
            className={cx(
              "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition duration-200",
              unlocked && "translate-x-5",
            )}
          />
          <span className="sr-only">Preview unlocked member downloads</span>
        </button>
      </div>

      <div className="relative mt-4">
        <ul className={cx("space-y-3", unlocked ? "" : "pointer-events-none blur-[3px] select-none")}>
          {VAULT_FILES.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-surface px-4 py-3">
              <div>
                <p className="text-sm font-semibold">{file.name}</p>
                <p className="text-xs text-muted">
                  {file.tier} · {file.detail}
                </p>
              </div>
              {unlocked ? (
                <a href={file.href} download className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-black">
                  Download
                </a>
              ) : (
                <span className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-xs text-zinc-400">Locked</span>
              )}
            </li>
          ))}
        </ul>
        {unlocked ? null : (
          <div className="absolute inset-0 grid place-items-center">
            <p className="rounded-full border border-white/10 bg-background/90 px-4 py-2 text-sm font-semibold">
              Members only
            </p>
          </div>
        )}
      </div>

      <Link href="/members" className="mt-8 inline-flex text-sm text-accent transition hover:text-amber-300">
        Back to memberships
      </Link>
    </div>
  );
}

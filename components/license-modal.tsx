"use client";

import { useEffect, useState } from "react";
import { LICENSES } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import type { Beat, LicenseId } from "@/lib/types";
import { useStudio } from "@/components/studio-provider";
import { primaryButton } from "@/components/ui";

export function LicenseModal() {
  const { licenseBeat, closeLicense, addToCart } = useStudio();

  useEffect(() => {
    if (!licenseBeat) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLicense();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [licenseBeat, closeLicense]);

  if (!licenseBeat) return null;

  return (
    <LicenseDialog
      key={licenseBeat.id}
      beat={licenseBeat}
      onClose={closeLicense}
      onAdd={addToCart}
    />
  );
}

function LicenseDialog({
  beat,
  onClose,
  onAdd,
}: {
  beat: Beat;
  onClose: () => void;
  onAdd: (beat: Beat, license: LicenseId) => void;
}) {
  const [tier, setTier] = useState<LicenseId>("premium");
  const [agreed, setAgreed] = useState(false);
  const selected = LICENSES.find((item) => item.id === tier) ?? LICENSES[1];

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center" role="presentation">
      <button type="button" className="absolute inset-0 bg-black/70" aria-label="Close license options" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="license-title"
        className="relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/[0.08] bg-background/95 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_25px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">Choose a license</p>
            <h2 id="license-title" className="mt-1 font-display text-2xl font-semibold text-foreground">
              {beat.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {beat.bpm} BPM · {beat.key} · {beat.style}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-white/50 transition-all hover:bg-white/10 hover:text-foreground active:scale-[0.98]"
          >
            Close
          </button>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {LICENSES.map((license) => {
            const active = license.id === tier;
            const exclusive = license.id === "exclusive";
            return (
              <button
                key={license.id}
                type="button"
                onClick={() => {
                  setTier(license.id);
                  setAgreed(false);
                }}
                aria-pressed={active}
                className={cx(
                  "rounded-2xl border p-4 text-left transition-all duration-200 active:scale-[0.98]",
                  exclusive
                    ? "border-accent bg-accent/10 shadow-[0_0_28px_rgba(212,175,55,0.16)]"
                    : active
                      ? "border-accent/70 bg-accent/10"
                      : "border-white/[0.08] bg-black/30 hover:border-white/25",
                  active && exclusive && "ring-1 ring-accent/60",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{license.name}</span>
                  {exclusive ? (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold tracking-wide text-ink uppercase">
                      Exclusive
                    </span>
                  ) : license.id === "premium" ? (
                    <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-bold tracking-wide text-accent uppercase">
                      Popular
                    </span>
                  ) : null}
                </span>
                <span className="mt-2 block font-display text-2xl text-foreground">{money(license.price)}</span>
                <span className="mt-1 block text-xs font-semibold tracking-wide text-accent uppercase">{license.detail}</span>
                <span className="mt-2 block text-sm leading-5 text-white/50">{license.blurb}</span>
              </button>
            );
          })}
        </div>

        <label className="mt-5 flex items-start gap-3 rounded-xl border border-white/[0.08] bg-black/30 p-3 text-sm leading-6 text-white/70">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
            className="mt-1 h-4 w-4 accent-accent"
          />
          <span>
            I have read and agree to the{" "}
            <a
              href={`/licensing#${selected.id}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent underline-offset-2 hover:underline"
            >
              {selected.name} terms
            </a>
            . Non-exclusive leases require a Prod. 10KTJay credit. Exclusive Rights pull this beat from the store
            after the order is confirmed. This box is required before the beat can be added to the cart.
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{agreed ? "License accepted." : "Accept the license agreement to continue."}</p>
          <button
            type="button"
            className={primaryButton}
            disabled={!agreed}
            onClick={() => onAdd(beat, tier)}
          >
            Add to cart · {money(selected.price)}
          </button>
        </div>
      </div>
    </div>
  );
}

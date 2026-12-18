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
        className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-line bg-panel p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">Licensing</p>
            <h2 id="license-title" className="mt-1 font-display text-2xl font-semibold text-foreground">
              {beat.title}
            </h2>
            <p className="mt-1 text-sm text-secondary">
              {beat.bpm} BPM · {beat.key} · {beat.style}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-secondary transition hover:text-foreground">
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
                  "rounded-lg border bg-background p-4 text-left transition",
                  exclusive ? "border-gold" : active ? "border-gold" : "border-line hover:border-secondary",
                )}
              >
                <span className="block text-xs font-semibold tracking-wide text-muted uppercase">{license.detail}</span>
                <span className="mt-1 block text-sm font-semibold text-foreground">{license.name}</span>
                <span className="mt-3 block font-display text-3xl text-gold">{money(license.price)}</span>
                <ul className="mt-4 space-y-2 border-t border-line pt-3 text-sm text-secondary">
                  {license.specs.map((spec) => (
                    <li key={spec.label} className="flex justify-between gap-3">
                      <span className="text-muted">{spec.label}</span>
                      <span className="text-right text-foreground">{spec.value}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <label className="mt-5 flex items-start gap-3 border border-line bg-background p-3 text-sm leading-6 text-secondary">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
          />
          <span>
            I have read and agree to the{" "}
            <a
              href={`/licensing#${selected.id}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-gold underline-offset-2 hover:underline"
            >
              {selected.name} terms
            </a>
            . Non-exclusive leases require a Prod. 10K Undergroundmix credit. Exclusive Rights pull this beat from the store
            after the order is confirmed.
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{agreed ? "License accepted." : "Accept the license agreement to continue."}</p>
          <button type="button" className={primaryButton} disabled={!agreed} onClick={() => onAdd(beat, tier)}>
            Add to Cart · {money(selected.price)}
          </button>
        </div>
      </div>
    </div>
  );
}

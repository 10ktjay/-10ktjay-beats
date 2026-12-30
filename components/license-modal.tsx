"use client";

import { LICENSES } from "@/lib/catalog";
import { useStudioConfig } from "@/components/studio/use-studio-config";
import { LayoutGroup, motion } from "framer-motion";
import { useEffect, useState } from "react";

import { PRODUCER_CREDIT } from "@/lib/brand";
import { formatPublishDate } from "@/lib/rights";
import { cx, money } from "@/lib/format";
import { resolveBeatTierPriceForBuyer } from "@/lib/custom-beat-prices";
import type { Beat, LicenseId } from "@/lib/types";
import { Portal } from "@/components/portal";
import { SalePrice } from "@/components/sale-price";
import { useStudio } from "@/components/studio-provider";
import { primaryButton } from "@/components/ui";

const TERM_LABELS = [
  { key: "advance", label: "Advance / Lease Fee" },
  { key: "masterRoyalty", label: "Master Royalty / Points" },
  { key: "publishingSplit", label: "Publishing Split" },
  { key: "credit", label: "Required Credit" },
] as const;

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
  onAdd: (beat: Beat, license: LicenseId, options?: { openCart?: boolean }) => void;
}) {
  const studioEmail = useStudioConfig().contactEmail;
  const { siteSettings, buyerCustomPrices } = useStudio();
  const [tier, setTier] = useState<LicenseId>("premium");
  const [agreed, setAgreed] = useState(false);
  const selected = LICENSES.find((item) => item.id === tier) ?? LICENSES[1];
  const beatFields = {
    id: beat.id,
    priceBasic: beat.priceBasic,
    pricePremium: beat.pricePremium,
    priceExclusive: beat.priceExclusive,
    salePrice: beat.salePrice,
  };
  const selectedPrice = resolveBeatTierPriceForBuyer(
    beatFields,
    tier,
    siteSettings,
    buyerCustomPrices,
  );
  const exclusiveMailto = `mailto:${studioEmail}?subject=${encodeURIComponent(
    `Exclusive paper · ${beat.title}`,
  )}&body=${encodeURIComponent(
    `I'd like to request custom producer agreement / SoundExchange LOD / prior-lease clearance for "${beat.title}".`,
  )}`;

  return (
    <Portal>
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center" role="presentation">
      <button type="button" className="absolute inset-0 bg-black/70" aria-label="Close license options" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="license-title"
        className="panel-modal relative z-10 max-h-[90dvh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto rounded-lg p-5 sm:p-6"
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
            <p className="mt-2 text-xs text-muted">
              First published {formatPublishDate(beat.publishedAt)}
              <span className="text-secondary"> · store timestamp only — not Copyright Office registration</span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-secondary transition hover:text-foreground">
            Close
          </button>
        </div>

        <LayoutGroup id="license-tiers">
          <div className="mt-5 grid gap-3 lg:grid-cols-3">
            {LICENSES.map((license) => {
              const active = license.id === tier;
              const exclusive = license.id === "exclusive";
              const priced = resolveBeatTierPriceForBuyer(
                beatFields,
                license.id,
                siteSettings,
                buyerCustomPrices,
              );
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
                    "relative rounded-lg border bg-background p-4 text-left transition",
                    exclusive && !active ? "border-gold" : active ? "border-transparent" : "border-line hover:border-secondary",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="license-tier-active"
                      className="absolute inset-0 rounded-lg border border-gold"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  ) : null}
                  <span className="relative z-[1] block text-xs font-semibold tracking-wide text-muted uppercase">{license.detail}</span>
                  <span className="relative z-[1] mt-1 block text-sm font-semibold text-foreground">{license.name}</span>
                  <span className="relative z-[1] mt-3 block font-display text-3xl text-gold">
                    <SalePrice priced={priced} amountClassName="font-display text-3xl text-gold" showLabel />
                  </span>
                  <p className="relative z-[1] mt-2 text-xs leading-5 text-secondary">{license.blurb}</p>

                  <ul className="relative z-[1] mt-4 space-y-2.5 border-t border-line pt-3 text-xs leading-5">
                    {TERM_LABELS.map((term) => (
                      <li key={term.key}>
                        <span className="block font-semibold tracking-wide text-gold uppercase">{term.label}</span>
                        <span className="mt-0.5 block text-secondary">{license.terms[term.key]}</span>
                      </li>
                    ))}
                  </ul>

                  <ul className="relative z-[1] mt-4 space-y-2 border-t border-line pt-3 text-sm text-secondary">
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
        </LayoutGroup>

        {tier === "exclusive" ? (
          <div className="mt-4 border border-gold/50 bg-canvas px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Label-ready?</p>
            <p className="mt-1 text-sm leading-6 text-secondary">
              Request a custom producer agreement, SoundExchange LOD, or prior-lease clearance. Exclusive licenses are not
              automatic copyright buyouts.
            </p>
            <a href={exclusiveMailto} className="mt-3 inline-flex text-sm font-semibold text-gold hover:underline">
              Email {studioEmail}
            </a>
          </div>
        ) : null}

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
            . Non-exclusive leases require “{PRODUCER_CREDIT}”. Exclusive Rights pull this beat from the store after the
            order is confirmed.
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {agreed
              ? "License accepted. Add to cart updates the header badge and opens Your cart."
              : "Accept the license agreement to continue."}
          </p>
          <button
            type="button"
            className={cx(primaryButton, "cta-sheen")}
            disabled={!agreed}
            onClick={() => onAdd(beat, tier, { openCart: true })}
          >
            <span className="cta-sheen-label">Add to cart · {money(selectedPrice.amount)}</span>
          </button>
        </div>
      </div>
    </div>
    </Portal>
  );
}

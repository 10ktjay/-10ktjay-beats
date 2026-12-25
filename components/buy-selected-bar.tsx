"use client";

import { LICENSES } from "@/lib/catalog";
import { money } from "@/lib/format";
import { multiBeatDiscountDollars, sheetFromSettings } from "@/lib/pricing";
import { discountFromPromo } from "@/lib/promo";
import type { LicenseId } from "@/lib/types";
import { useStudio } from "@/components/studio-provider";
import { primaryButton } from "@/components/ui";

export function BuySelectedBar({
  count,
  license,
  onLicense,
  onBuy,
  disabled,
  hideLicense,
}: {
  count: number;
  license: LicenseId;
  onLicense: (license: LicenseId) => void;
  onBuy: () => void;
  disabled?: boolean;
  hideLicense?: boolean;
}) {
  const { items, promo, siteSettings } = useStudio();
  if (count <= 0) return null;
  const sheet = sheetFromSettings(siteSettings);
  const selectedEstimate = items.reduce((sum, item) => sum + item.price, 0);
  const multiOff = multiBeatDiscountDollars(selectedEstimate, Math.max(items.length, count), sheet.multiBeatDiscountPct);
  const promoOff = discountFromPromo(Math.max(0, selectedEstimate - multiOff), promo, {
    itemCount: Math.max(1, items.length || count),
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[5.75rem] z-30 flex justify-center px-3 sm:bottom-24">
      <div className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-white/12 bg-[#0c0c0e]/92 px-3 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <p className="text-sm font-semibold text-white">{count} selected</p>
        {hideLicense ? null : (
        <div className="flex gap-1">
          {LICENSES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onLicense(item.id)}
              className={
                license === item.id
                  ? "rounded-full bg-[#E11D2E] px-2.5 py-1 text-[11px] font-semibold text-white"
                  : "rounded-full border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-secondary"
              }
            >
              {item.name}
            </button>
          ))}
        </div>
        )}
        {count >= 2 && sheet.multiBeatDiscountPct > 0 ? (
          <p className="text-xs text-gold">Bundle {sheet.multiBeatDiscountPct}% off at checkout</p>
        ) : null}
        {promoOff > 0 ? <p className="text-xs text-gold">Promo −{money(promoOff)}</p> : null}
        <button type="button" className={primaryButton + " ml-auto"} disabled={disabled} onClick={onBuy}>
          Buy Selected
        </button>
      </div>
    </div>
  );
}

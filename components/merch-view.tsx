import { MerchBuyButton } from "@/components/merch-buy-button";
import { SalePrice } from "@/components/sale-price";
import { StudioHeaderShell, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { money } from "@/lib/format";
import { merchSaleActive, type MerchItem } from "@/lib/merch";
import type { PricedAmount } from "@/lib/pricing";

const MERCH_STORE_IMAGE = "/images/sections/merch-store.jpg";

function merchPriced(item: MerchItem): PricedAmount {
  const onSale = merchSaleActive(item);
  const amount = onSale && item.sale_price_cents != null ? item.sale_price_cents / 100 : item.price;
  return {
    regular: item.price,
    amount,
    onSale,
    label: onSale ? "Sale" : "",
  };
}

export function MerchView({ items }: { items: MerchItem[] }) {
  return (
    <div className="relative overflow-hidden">
      <StudioPhotoBackdrop src={MERCH_STORE_IMAGE} className="absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_55%_at_50%_-10%,rgba(225,29,46,0.18),transparent_58%),linear-gradient(180deg,rgba(7,7,9,0.52)_0%,rgba(7,7,9,0.66)_42%,rgba(12,6,8,0.8)_100%)]"
        aria-hidden="true"
      />

      <div className="relative z-[1] mx-auto max-w-7xl px-4 py-8">
        <StudioHeaderShell src={MERCH_STORE_IMAGE}>
          <p className="micro-label">Store</p>
          <h1 className="mt-2 font-display text-[clamp(1.85rem,5vw,2.75rem)] font-bold tracking-[-0.035em] text-white">
            Merch
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#94A3B8]">
            Official 10K Underground gear. New drops land here when they go live.
          </p>
        </StudioHeaderShell>

        {items.length === 0 ? (
          <div className="glass-hairline mx-auto mt-8 max-w-xl rounded-2xl p-8 text-center">
            <p className="micro-label">Coming soon</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-white">Merch coming soon</h2>
            <p className="mt-3 text-sm leading-6 text-[#94A3B8]">
              The merch rack is being stocked. Check back after the next drop.
            </p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const priced = merchPriced(item);
              return (
                <li key={item.id} className="glass-hairline overflow-hidden rounded-2xl">
                  <div className="aspect-[4/3] bg-[#07070b]/60">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-xs font-semibold tracking-wide text-[#94A3B8] uppercase">
                        10K
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-white">{item.title}</p>
                      {priced.onSale ? (
                        <span className="inline-flex items-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FF8FA3] uppercase">
                          Sale
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1">
                      {priced.onSale ? (
                        <SalePrice
                          priced={priced}
                          showLabel={false}
                          amountClassName="font-semibold text-[#E11D2E]"
                        />
                      ) : (
                        <p className="text-sm font-semibold text-[#E11D2E]">{money(item.price)}</p>
                      )}
                    </div>
                    {item.sizes.length > 0 ? (
                      <p className="mt-2 text-xs tracking-wide text-[#94A3B8] uppercase">
                        {item.sizes.join(" · ")}
                      </p>
                    ) : null}
                    {item.description ? (
                      <p className="mt-2 text-sm leading-6 text-[#94A3B8]">{item.description}</p>
                    ) : null}
                    <MerchBuyButton item={item} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

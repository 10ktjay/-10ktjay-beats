import { StudioHeaderShell, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { money } from "@/lib/format";
import type { MerchItem } from "@/lib/merch";

const MERCH_STORE_IMAGE = "/images/sections/merch-store.jpg";

export function MerchView({ items }: { items: MerchItem[] }) {
  return (
    <div className="relative overflow-hidden">
      <StudioPhotoBackdrop src={MERCH_STORE_IMAGE} className="absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07070b]/78 via-[#07070b]/88 to-[#07070b]"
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
            {items.map((item) => (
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
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-1 text-sm font-semibold text-[#E11D2E]">{money(item.price)}</p>
                  {item.description ? (
                    <p className="mt-2 text-sm leading-6 text-[#94A3B8]">{item.description}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

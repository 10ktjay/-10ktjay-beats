import Link from "next/link";
import { LICENSES } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import type { LicenseId } from "@/lib/types";

const ROWS = [
  { key: "detail", label: "Files" },
  { key: "streams", label: "Streams" },
  { key: "downloads", label: "Downloads / sales" },
  { key: "videos", label: "Videos" },
  { key: "commercial", label: "Commercial / sync" },
] as const;

function specValue(license: (typeof LICENSES)[number], key: (typeof ROWS)[number]["key"]) {
  if (key === "detail") return license.detail;
  const label =
    key === "streams"
      ? "Streams"
      : key === "downloads"
        ? "Downloads / sales"
        : key === "videos"
          ? "Videos"
          : "Commercial / sync";
  return license.specs.find((spec) => spec.label === label)?.value ?? "—";
}

type Props = {
  variant?: "store" | "legal";
  prices?: Partial<Record<LicenseId, number>>;
};

/** Side-by-side Basic / Premium / Exclusive comparison for the beat store. */
export function LicenseComparison({ variant = "store", prices }: Props) {
  const legal = variant === "legal";

  return (
    <section
      id="compare-licenses"
      className={
        legal
          ? "mt-8 overflow-x-auto rounded-2xl border border-line bg-panel/80"
          : "mx-auto max-w-7xl scroll-mt-24 px-4"
      }
      aria-labelledby="license-compare-heading"
    >
      {!legal ? (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#E11D2E] uppercase">Licenses</p>
            <h2
              id="license-compare-heading"
              className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl"
            >
              Compare lease tiers
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#94A3B8]">
              Basic, Premium, and Exclusive — pick a tier before you add beats to cart.
            </p>
          </div>
          <Link href="/licensing" className="text-sm font-semibold text-[#E11D2E] hover:underline">
            Full license terms
          </Link>
        </div>
      ) : (
        <h2 id="license-compare-heading" className="sr-only">
          License comparison
        </h2>
      )}

      {!legal ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {LICENSES.map((license, index) => {
            const price = prices?.[license.id] ?? license.price;
            const featured = license.id === "premium";
            return (
              <div
                key={license.id}
                className={cx(
                  "editorial-card rounded-2xl border bg-[#0D0D0D]/92 p-4 backdrop-blur-xl sm:p-5",
                  featured ? "border-[#E11D2E]/45 shadow-[0_0_28px_rgba(225,29,46,0.16)]" : "border-white/[0.1]",
                )}
              >
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#E11D2E] uppercase">
                  {featured ? "Most booked" : `Tier ${index + 1}`}
                </p>
                <p className="mt-2 font-display text-xl font-bold tracking-[-0.03em] text-white">{license.name}</p>
                <p className="mt-1 font-display text-2xl font-bold tracking-tight text-[#E11D2E]">{money(price)}</p>
                <p className="mt-3 text-sm leading-6 text-[#94A3B8]">{license.blurb}</p>
                <p className="mt-3 text-xs font-semibold text-[#E5E7EB]">{license.detail}</p>
              </div>
            );
          })}
        </div>
      ) : null}

      <div
        className={
          legal
            ? "min-w-[36rem]"
            : "overflow-x-auto rounded-2xl border border-white/[0.1] bg-[#0D0D0D]/92 backdrop-blur-xl"
        }
      >
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-3 font-semibold sm:px-4">Feature</th>
              {LICENSES.map((license) => (
                <th key={license.id} className="px-3 py-3 font-semibold sm:px-4">
                  <span className="block text-foreground normal-case">{license.name}</span>
                  <span className="mt-1 block font-display text-lg text-[#E11D2E] normal-case tracking-normal">
                    {money(prices?.[license.id] ?? license.price)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} className="border-b border-white/[0.06] last:border-b-0">
                <th scope="row" className="px-3 py-3 text-xs font-semibold tracking-wide text-muted uppercase sm:px-4">
                  {row.label}
                </th>
                {LICENSES.map((license) => (
                  <td key={`${license.id}-${row.key}`} className="px-3 py-3 text-secondary sm:px-4">
                    {specValue(license, row.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

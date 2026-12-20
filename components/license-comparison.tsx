import Link from "next/link";
import { LICENSES } from "@/lib/catalog";
import { money } from "@/lib/format";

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
  /** Compact store section vs full legal page. */
  variant?: "store" | "legal";
};

/** Side-by-side Basic / Premium / Exclusive comparison for the beat store. */
export function LicenseComparison({ variant = "store" }: Props) {
  const legal = variant === "legal";

  return (
    <section
      id="compare-licenses"
      className={
        legal
          ? "mt-8 overflow-x-auto rounded-2xl border border-line bg-panel/80"
          : "mx-auto max-w-7xl scroll-mt-20 px-4 pb-10"
      }
      aria-labelledby="license-compare-heading"
    >
      {!legal ? (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="license-compare-heading" className="font-display text-2xl font-semibold text-foreground">
              Compare licenses
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Basic, Premium, and Exclusive side by side — full terms on the licensing page.
            </p>
          </div>
          <Link href="/licensing" className="text-sm font-semibold text-gold hover:underline">
            Full license terms
          </Link>
        </div>
      ) : (
        <h2 id="license-compare-heading" className="sr-only">
          License comparison
        </h2>
      )}

      <div
        className={
          legal
            ? "min-w-[36rem]"
            : "overflow-x-auto rounded-2xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl"
        }
      >
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-line-soft text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-3 font-semibold sm:px-4">Feature</th>
              {LICENSES.map((license) => (
                <th key={license.id} className="px-3 py-3 font-semibold sm:px-4">
                  <span className="block text-foreground normal-case">{license.name}</span>
                  <span className="mt-1 block font-display text-lg text-gold normal-case tracking-normal">
                    {money(license.price)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} className="border-b border-line-soft/80 last:border-b-0">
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

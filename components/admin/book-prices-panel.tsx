"use client";

import { ALL_BOOK_PACKAGES, packageTurnaroundLabel } from "@/lib/catalog";
import { money } from "@/lib/format";

export function BookPricesPanel() {
  return (
    <div className="mt-8 rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="font-display text-lg font-semibold text-foreground">Book Me price sheet</h2>
      <p className="mt-1 text-sm text-muted">
        Canonical package prices from catalog (USD). Deposit math uses 50% of quoted total including rush.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted uppercase">
              <th className="px-2 py-2 font-semibold">ID</th>
              <th className="px-2 py-2 font-semibold">Package</th>
              <th className="px-2 py-2 font-semibold">Category</th>
              <th className="px-2 py-2 font-semibold">Turnaround</th>
              <th className="px-2 py-2 font-semibold text-right">Price</th>
              <th className="px-2 py-2 font-semibold text-right">Cents</th>
              <th className="px-2 py-2 font-semibold text-right">Rush</th>
            </tr>
          </thead>
          <tbody>
            {ALL_BOOK_PACKAGES.map((item) => (
              <tr key={item.id} className="border-b border-line-soft last:border-b-0">
                <td className="px-2 py-2 font-mono text-xs text-muted">{item.id}</td>
                <td className="px-2 py-2 text-foreground">{item.name}</td>
                <td className="px-2 py-2 capitalize text-secondary">{item.category}</td>
                <td className="px-2 py-2 text-secondary">{packageTurnaroundLabel(item)}</td>
                <td className="px-2 py-2 text-right font-semibold text-gold">{money(item.price)}</td>
                <td className="px-2 py-2 text-right text-muted">{Math.round(item.price * 100)}</td>
                <td className="px-2 py-2 text-right text-secondary">{money(item.rush)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

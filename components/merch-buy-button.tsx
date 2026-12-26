"use client";

import { useState } from "react";
import { inputClass, primaryButton } from "@/components/ui";
import type { MerchItem } from "@/lib/merch";

export function MerchBuyButton({ item }: { item: MerchItem }) {
  const [size, setSize] = useState(item.sizes[0] ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout/merch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          selectedOption: size,
          quantity: 1,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; url?: string; error?: string };
      if (!response.ok || !data.ok || !data.url) {
        setError(data.error || "Could not start merch checkout.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Could not start merch checkout.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      {item.sizes.length > 0 ? (
        <select
          className={inputClass}
          value={size}
          onChange={(event) => setSize(event.target.value)}
          aria-label={`${item.title} size`}
        >
          {item.sizes.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : null}
      <button type="button" className={primaryButton} disabled={pending} onClick={() => void checkout()}>
        {pending ? "Starting checkout…" : "Buy"}
      </button>
      {error ? <p className="text-xs text-[#FF8FA3]">{error}</p> : null}
    </div>
  );
}

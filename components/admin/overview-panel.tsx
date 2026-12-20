"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import { Banner } from "@/components/ui";

type Kpis = {
  pendingModeration: number;
  openBookings: number;
  recentRevenue: string;
  totalUsers: number;
  windowDays: number;
};

export function OverviewPanel({ onJump }: { onJump: (tab: string) => void }) {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/overview");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        kpis?: Kpis;
        error?: string;
        warnings?: string[];
      } | null;
      if (!response.ok || !data?.ok || !data.kpis) {
        setError(data?.error ?? "Could not load overview.");
        return;
      }
      setKpis(data.kpis);
      setWarnings(data.warnings ?? []);
    } catch {
      setError("Overview request failed.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = kpis
    ? [
        {
          label: "Pending moderation",
          value: String(kpis.pendingModeration),
          hint: "React · Q&A · Stories",
          tab: "moderation",
        },
        {
          label: "Open orders / bookings",
          value: String(kpis.openBookings),
          hint: "Not delivered yet",
          tab: "orders",
        },
        {
          label: "Recent revenue",
          value: kpis.recentRevenue,
          hint: `Last ${kpis.windowDays} days`,
          tab: "orders",
        },
        {
          label: "Total users",
          value: String(kpis.totalUsers),
          hint: "Profiles",
          tab: "users",
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-semibold text-white sm:text-2xl">Overview</h2>
        <p className="mt-1 text-sm text-[#A1A1AA]">Live desk pulse — tap a card to jump into the queue.</p>
      </div>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {warnings.length ? (
        <Banner tone="error">Some counters may be incomplete: {warnings.join(" · ")}</Banner>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onJump(card.tab)}
            className={`${ADMIN_GLASS} p-4 text-left transition hover:border-[#E11D2E]/40`}
          >
            <p className="text-[10px] font-semibold tracking-[0.14em] text-[#71717A] uppercase">{card.label}</p>
            <p className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">{card.value}</p>
            <p className="mt-1 text-xs" style={{ color: ADMIN_ACCENT }}>
              {card.hint}
            </p>
          </button>
        ))}
        {!kpis && !error ? (
          <div className={`${ADMIN_GLASS} col-span-2 p-4 text-sm text-[#A1A1AA] lg:col-span-4`}>
            Loading KPIs…
          </div>
        ) : null}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { money } from "@/lib/format";
import { Banner, ghostButton } from "@/components/ui";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import { DEFAULT_TIP_JAR } from "@/lib/tip-jar";

type DonationRow = {
  id: string;
  amount_cents: number;
  donor_name: string;
  message: string | null;
  shoutout_public: boolean;
  shoutout_hidden: boolean;
  status: string;
  email: string | null;
  source: string;
  created_at: string;
};

type Totals = {
  count: number;
  totalCents: number;
  shoutoutCount: number;
  pendingCount: number;
};

export function OwnerDonations({
  settings,
  onSettingsChange,
}: {
  settings: SiteSettings;
  onSettingsChange: (next: SiteSettings) => void;
}) {
  const [donations, setDonations] = useState<DonationRow[]>([]);
  const [totals, setTotals] = useState<Totals>({
    count: 0,
    totalCents: 0,
    shoutoutCount: 0,
    pendingCount: 0,
  });
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const tip = settings.tip_jar ?? DEFAULT_TIP_JAR;

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/owner/donations");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        donations?: DonationRow[];
        totals?: Totals;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load donations.");
        return;
      }
      setDonations(data.donations ?? []);
      if (data.totals) setTotals(data.totals);
    } catch {
      setError("Donations API unreachable.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleHidden(row: DonationRow) {
    setError("");
    const response = await fetch("/api/owner/donations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, shoutout_hidden: !row.shoutout_hidden }),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      donation?: DonationRow;
      error?: string;
    } | null;
    if (!response.ok || !data?.ok || !data.donation) {
      setError(data?.error ?? "Could not update shoutout.");
      return;
    }
    setDonations((rows) => rows.map((item) => (item.id === row.id ? data.donation! : item)));
    setNote(data.donation.shoutout_hidden ? "Shoutout hidden." : "Shoutout visible.");
    void load();
  }

  async function saveTipSettings(patch: Partial<typeof tip>) {
    const nextTip = { ...tip, ...patch };
    const next = { ...settings, tip_jar: nextTip };
    onSettingsChange(next);
    setNote("");
    setError("");
    try {
      const response = await fetch("/api/owner/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: next }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        settings?: SiteSettings;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not save tip jar settings.");
        return;
      }
      if (data.settings) onSettingsChange({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      setNote("Tip jar settings saved.");
    } catch {
      setError("Could not save tip jar settings.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-black/30 p-3">
        <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Tip jar settings</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#E11D2E]"
              checked={tip.enabled}
              onChange={(event) => void saveTipSettings({ enabled: event.target.checked })}
            />
            Enabled site-wide
          </label>
          <label className="flex items-center gap-2 text-sm text-secondary">
            CTA
            <input
              className="h-9 rounded-lg border border-white/12 bg-black/40 px-2 text-sm text-foreground"
              value={tip.cta}
              onChange={(event) => onSettingsChange({ ...settings, tip_jar: { ...tip, cta: event.target.value } })}
              onBlur={() => void saveTipSettings({ cta: tip.cta })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-secondary">
            Presets ($)
            <input
              className="h-9 w-40 rounded-lg border border-white/12 bg-black/40 px-2 text-sm text-foreground"
              defaultValue={tip.presets.join(",")}
              onBlur={(event) => {
                const presets = event.target.value
                  .split(/[,\s]+/)
                  .map((part) => Number(part))
                  .filter((n) => Number.isFinite(n) && n >= 1);
                if (presets.length) void saveTipSettings({ presets });
              }}
            />
          </label>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Paid tips" value={String(totals.count)} />
        <Stat label="Total" value={money(totals.totalCents / 100)} />
        <Stat label="Live shoutouts" value={String(totals.shoutoutCount)} />
      </div>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {note ? <Banner tone="ok">{note}</Banner> : null}

      <ul className="space-y-2">
        {donations.length === 0 ? (
          <li className="text-sm text-[#D1D5DB]">No tips yet.</li>
        ) : (
          donations.map((row) => (
            <li key={row.id} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {money(row.amount_cents / 100)} · {row.donor_name || "Anonymous"}
                  </p>
                  <p className="text-xs text-muted">
                    {row.status} · {row.source}
                    {row.email ? ` · ${row.email}` : ""}
                    {row.shoutout_public ? " · shoutout" : ""}
                    {row.shoutout_hidden ? " · hidden" : ""}
                  </p>
                  {row.message ? <p className="mt-1 text-sm text-secondary">{row.message}</p> : null}
                </div>
                {row.shoutout_public ? (
                  <button
                    type="button"
                    className={ghostButton + " h-8 px-3 text-xs"}
                    onClick={() => void toggleHidden(row)}
                  >
                    {row.shoutout_hidden ? "Show shoutout" : "Hide shoutout"}
                  </button>
                ) : null}
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-3">
      <p className="text-[11px] tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 font-display text-xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

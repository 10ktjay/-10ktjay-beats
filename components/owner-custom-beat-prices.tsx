"use client";

import { useEffect, useState, type FormEvent } from "react";
import { money } from "@/lib/format";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type CustomPriceRow = {
  id: string;
  buyer_email: string | null;
  buyer_user_id: string | null;
  beat_id: string | null;
  license_tier: string | null;
  custom_price_cents: number;
  custom_price: number;
  expires_at: string | null;
  created_at: string;
};

type BeatOption = { id: string; title: string };

const emptyForm = {
  buyer_email: "",
  buyer_user_id: "",
  beat_id: "",
  license_tier: "",
  custom_price: "",
  expires_at: "",
};

export function OwnerCustomBeatPrices({
  beats,
  canEdit,
}: {
  beats: BeatOption[];
  canEdit: boolean;
}) {
  const [rows, setRows] = useState<CustomPriceRow[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      setError("");
      try {
        const res = await fetch("/api/owner/custom-beat-prices", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          prices?: CustomPriceRow[];
          error?: string;
        } | null;
        if (!active) return;
        if (!res.ok || !data?.ok) {
          setError(data?.error ?? "Could not load custom prices.");
          return;
        }
        setRows(data.prices ?? []);
      } catch {
        if (!active) return;
        setError("Could not load custom prices.");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    if (!canEdit) return;
    setPending(true);
    setNote("");
    setError("");
    try {
      const res = await fetch("/api/owner/custom-beat-prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyer_email: form.buyer_email.trim() || null,
          buyer_user_id: form.buyer_user_id.trim() || null,
          beat_id: form.beat_id.trim() || null,
          license_tier: form.license_tier.trim() || null,
          custom_price: Number(form.custom_price),
          expires_at: form.expires_at.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        price?: CustomPriceRow;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data.price) {
        setError(data?.error ?? "Could not create override.");
        return;
      }
      setRows((prev) => [data.price!, ...prev]);
      setForm(emptyForm);
      setNote("Buyer price override created (audited).");
    } catch {
      setError("Could not create override.");
    } finally {
      setPending(false);
    }
  }

  async function onRevoke(id: string) {
    if (!canEdit) return;
    if (!window.confirm("Revoke this buyer price override?")) return;
    setPending(true);
    setError("");
    setNote("");
    try {
      const res = await fetch(`/api/owner/custom-beat-prices/${id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "Could not revoke override.");
        return;
      }
      setRows((prev) => prev.filter((row) => row.id !== id));
      setNote("Override revoked (audited).");
    } catch {
      setError("Could not revoke override.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-black/25 p-3">
        <p className="mb-1 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">
          Buyer custom beat prices
        </p>
        <p className="mb-3 text-sm text-[#A1A1AA]">
          Scoped overrides for a buyer email and/or user id. Optional beat and lease tier. Checkout and
          signed-in /beats resolve buyer override first, then sale/tier. Promos still apply after.
        </p>

        <form onSubmit={onCreate} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Buyer email *">
            <input
              className={inputClass}
              type="email"
              value={form.buyer_email}
              onChange={(e) => setForm((p) => ({ ...p, buyer_email: e.target.value }))}
              placeholder="buyer@email.com"
              disabled={!canEdit || pending}
            />
          </Field>
          <Field label="Buyer user id (optional)">
            <input
              className={inputClass}
              value={form.buyer_user_id}
              onChange={(e) => setForm((p) => ({ ...p, buyer_user_id: e.target.value }))}
              placeholder="uuid"
              disabled={!canEdit || pending}
            />
          </Field>
          <Field label="Custom price ($)">
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              required
              value={form.custom_price}
              onChange={(e) => setForm((p) => ({ ...p, custom_price: e.target.value }))}
              disabled={!canEdit || pending}
            />
          </Field>
          <Field label="Beat (optional)">
            <select
              className={inputClass}
              value={form.beat_id}
              onChange={(e) => setForm((p) => ({ ...p, beat_id: e.target.value }))}
              disabled={!canEdit || pending}
            >
              <option value="">All beats</option>
              {beats.map((beat) => (
                <option key={beat.id} value={beat.id}>
                  {beat.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="License tier (optional)">
            <select
              className={inputClass}
              value={form.license_tier}
              onChange={(e) => setForm((p) => ({ ...p, license_tier: e.target.value }))}
              disabled={!canEdit || pending}
            >
              <option value="">All tiers</option>
              <option value="basic">Basic</option>
              <option value="premium">Premium</option>
              <option value="exclusive">Exclusive</option>
            </select>
          </Field>
          <Field label="Expires at (optional)">
            <input
              className={inputClass}
              type="datetime-local"
              value={form.expires_at}
              onChange={(e) => setForm((p) => ({ ...p, expires_at: e.target.value }))}
              disabled={!canEdit || pending}
            />
          </Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" className={primaryButton} disabled={!canEdit || pending}>
              Create override
            </button>
          </div>
        </form>
      </div>

      {note ? <Banner tone="ok">{note}</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/20">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-white/10 text-xs tracking-wide text-[#71717A] uppercase">
            <tr>
              <th className="px-3 py-2 font-semibold">Buyer</th>
              <th className="px-3 py-2 font-semibold">Beat</th>
              <th className="px-3 py-2 font-semibold">Tier</th>
              <th className="px-3 py-2 font-semibold">Price</th>
              <th className="px-3 py-2 font-semibold">Expires</th>
              <th className="px-3 py-2 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-[#71717A]">
                  No buyer overrides yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const beatTitle =
                  beats.find((b) => b.id === row.beat_id || `upload-${b.id}` === row.beat_id)?.title ??
                  row.beat_id ??
                  "All beats";
                return (
                  <tr key={row.id} className="border-b border-white/[0.06] last:border-b-0">
                    <td className="px-3 py-2">
                      <p className="font-medium text-white">{row.buyer_email || "—"}</p>
                      {row.buyer_user_id ? (
                        <p className="font-mono text-[10px] text-[#71717A]">{row.buyer_user_id}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-[#D4D4D8]">{beatTitle}</td>
                    <td className="px-3 py-2 text-[#D4D4D8]">{row.license_tier || "all"}</td>
                    <td className="px-3 py-2 font-semibold text-[#E11D2E]">{money(row.custom_price)}</td>
                    <td className="px-3 py-2 text-[#A1A1AA]">
                      {row.expires_at ? new Date(row.expires_at).toLocaleString() : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        className={ghostButton}
                        disabled={!canEdit || pending}
                        onClick={() => void onRevoke(row.id)}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

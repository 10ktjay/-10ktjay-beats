"use client";

import { useEffect, useState, type FormEvent } from "react";
import { money } from "@/lib/format";
import type { MerchItem } from "@/lib/merch";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

export function OwnerMerchManager() {
  const [items, setItems] = useState<MerchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [description, setDescription] = useState("");

  function applyMerchPayload(data: { ok?: boolean; items?: MerchItem[]; error?: string }, ok: boolean) {
    if (!ok || !data.ok) {
      setItems([]);
      setToast({
        tone: "error",
        message: data.error || "Merch table is not available yet. Paste PASTE_MERCH_ITEMS.sql in Supabase.",
      });
      return;
    }
    setItems(data.items ?? []);
  }

  function load() {
    fetch("/api/admin/merch", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { ok?: boolean; items?: MerchItem[]; error?: string };
        applyMerchPayload(data, response.ok);
      })
      .catch(() => {
        setItems([]);
        setToast({ tone: "error", message: "Could not load merch." });
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/merch", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { ok?: boolean; items?: MerchItem[]; error?: string };
        if (!active) return;
        applyMerchPayload(data, response.ok);
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
        setToast({ tone: "error", message: "Could not load merch." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/merch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          price: Number(price),
          image_url: imageUrl,
          description,
          active: true,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not add merch item." });
        return;
      }
      setTitle("");
      setPrice("");
      setImageUrl("");
      setDescription("");
      setToast({ tone: "ok", message: "Merch item added." });
      load();
    } finally {
      setPending(false);
    }
  }

  async function toggleActive(item: MerchItem) {
    setPending(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/merch", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, active: !item.active }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not update merch item." });
        return;
      }
      setToast({ tone: "ok", message: item.active ? "Item hidden." : "Item is live." });
      load();
    } finally {
      setPending(false);
    }
  }

  async function removeItem(item: MerchItem) {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    setPending(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/merch", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not delete merch item." });
        return;
      }
      setToast({ tone: "ok", message: "Merch item deleted." });
      load();
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card-surface overflow-hidden rounded-2xl">
      <div className="border-b border-white/10 px-4 py-4 sm:px-5">
        <p className="text-[10px] font-bold tracking-[0.2em] text-[#E11D2E] uppercase">Merch</p>
        <h2 className="mt-1 font-display text-2xl font-semibold text-[#F3F4F6]">Merch Manager</h2>
        <p className="mt-1 text-sm text-[#D1D5DB]">
          Add store items, hide or publish them, and delete drops. Visible to admin and owner only.
        </p>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        {toast ? <Banner tone={toast.tone}>{toast.message}</Banner> : null}
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void onAdd(event)}>
          <Field label="Title" htmlFor="merch-title">
            <input
              id="merch-title"
              className={inputClass}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </Field>
          <Field label="Price" htmlFor="merch-price">
            <input
              id="merch-price"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
            />
          </Field>
          <Field label="Image URL (optional)" htmlFor="merch-image">
            <input
              id="merch-image"
              className={inputClass}
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="https://"
            />
          </Field>
          <Field label="Description (optional)" htmlFor="merch-description">
            <input
              id="merch-description"
              className={inputClass}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <button type="submit" className={primaryButton} disabled={pending}>
              Add item
            </button>
          </div>
        </form>

        {loading ? <p className="text-sm text-[#D1D5DB]">Loading merch…</p> : null}
        {!loading && items.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">No merch items yet.</p>
        ) : null}
        <ul className="divide-y divide-white/10 rounded-2xl border border-white/10">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  {money(item.price)} · {item.active ? "Live" : "Hidden"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void toggleActive(item)}
                >
                  {item.active ? "Hide" : "Publish"}
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void removeItem(item)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

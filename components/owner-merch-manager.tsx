"use client";

import { useEffect, useState, type FormEvent } from "react";
import { money } from "@/lib/format";
import {
  DEFAULT_MERCH_SIZES,
  fulfillmentStatusLabel,
  fulfillmentTypeLabel,
  merchSaleActive,
  type MerchFulfillmentType,
  type MerchItem,
  type MerchOrder,
} from "@/lib/merch";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

const FILE_INPUT_CLASS =
  "block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white";

function sizesLabel(sizes: string[]) {
  return sizes.join(", ");
}

function centsToDollars(cents: number) {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function OwnerMerchManager() {
  const [items, setItems] = useState<MerchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [onSale, setOnSale] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [sizes, setSizes] = useState(sizesLabel([...DEFAULT_MERCH_SIZES]));
  const [sortOrder, setSortOrder] = useState("0");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [fulfillmentType, setFulfillmentType] = useState<MerchFulfillmentType>("self_ship");
  const [providerName, setProviderName] = useState("");
  const [externalSku, setExternalSku] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [orders, setOrders] = useState<MerchOrder[]>([]);
  const [ordersError, setOrdersError] = useState<string | null>(null);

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

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setPrice("");
    setSalePrice("");
    setOnSale(false);
    setImageUrl("");
    setImageFile(null);
    setDescription("");
    setSizes(sizesLabel([...DEFAULT_MERCH_SIZES]));
    setSortOrder("0");
    setFileInputKey((key) => key + 1);
    setFulfillmentType("self_ship");
    setProviderName("");
    setExternalSku("");
    setWebhookUrl("");
  }

  function loadOrders() {
    fetch("/api/admin/merch/orders", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { ok?: boolean; orders?: MerchOrder[]; error?: string };
        if (!response.ok || !data.ok) {
          setOrders([]);
          setOrdersError(data.error || "Could not load merch orders.");
          return;
        }
        setOrders(data.orders ?? []);
        setOrdersError(null);
      })
      .catch(() => {
        setOrders([]);
        setOrdersError("Could not load merch orders.");
      });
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
    loadOrders();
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
    fetch("/api/admin/merch/orders", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { ok?: boolean; orders?: MerchOrder[]; error?: string };
        if (!active) return;
        if (!response.ok || !data.ok) {
          setOrders([]);
          setOrdersError(data.error || "Could not load merch orders.");
          return;
        }
        setOrders(data.orders ?? []);
        setOrdersError(null);
      })
      .catch(() => {
        if (!active) return;
        setOrders([]);
        setOrdersError("Could not load merch orders.");
      });
    return () => {
      active = false;
    };
  }, []);

  function startEdit(item: MerchItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setPrice(centsToDollars(item.price_cents));
    setSalePrice(item.sale_price_cents == null ? "" : centsToDollars(item.sale_price_cents));
    setOnSale(item.on_sale);
    setImageUrl(item.image_url ?? "");
    setImageFile(null);
    setDescription(item.description ?? "");
    setSizes(sizesLabel(item.sizes));
    setSortOrder(String(item.sort_order));
    setFileInputKey((key) => key + 1);
    setFulfillmentType(item.fulfillment_type);
    setProviderName(item.fulfillment_provider ?? "");
    setExternalSku(item.external_sku ?? "");
    setWebhookUrl(item.fulfillment_webhook_url ?? "");
    setToast(null);
  }

  async function resolveImageUrl() {
    if (!imageFile) return imageUrl.trim();
    if (!imageFile.type.startsWith("image/")) {
      throw new Error("Choose an image file.");
    }
    const { uploadFileDirectToR2 } = await import("@/lib/admin-upload-client");
    const uploaded = await uploadFileDirectToR2(imageFile, "covers");
    if (!uploaded.url) throw new Error("Upload finished without a public image URL.");
    return uploaded.url;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setToast(null);
    const wasEditing = Boolean(editingId);
    try {
      const uploadedUrl = await resolveImageUrl();
      const payload = {
        title,
        price: Number(price),
        sale_price: salePrice.trim() === "" ? null : Number(salePrice),
        on_sale: onSale,
        image_url: uploadedUrl,
        description,
        sizes,
        sort_order: Number.parseInt(sortOrder, 10) || 0,
        fulfillment_type: fulfillmentType,
        fulfillment_provider: fulfillmentType === "self_ship" ? null : providerName,
        external_sku: fulfillmentType === "self_ship" ? null : externalSku,
        fulfillment_webhook_url: fulfillmentType === "self_ship" ? null : webhookUrl,
        ...(wasEditing ? {} : { active: true }),
      };
      const response = await fetch("/api/admin/merch", {
        method: wasEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(wasEditing ? { id: editingId, ...payload } : payload),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not save merch item." });
        return;
      }
      resetForm();
      setToast({ tone: "ok", message: wasEditing ? "Merch item updated." : "Merch item added." });
      load();
    } catch (err) {
      setToast({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not save merch item.",
      });
    } finally {
      setPending(false);
    }
  }

  async function patchItem(item: MerchItem, patch: Record<string, unknown>, okMessage: string) {
    setPending(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/merch", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, ...patch }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not update merch item." });
        return;
      }
      setToast({ tone: "ok", message: okMessage });
      load();
    } finally {
      setPending(false);
    }
  }

  async function toggleSale(item: MerchItem) {
    if (!item.on_sale && item.sale_price_cents == null) {
      setToast({ tone: "error", message: "Edit the item and set a sale price before putting it on sale." });
      return;
    }
    await patchItem(
      item,
      { on_sale: !item.on_sale },
      item.on_sale ? "Sale removed." : "Item is on sale.",
    );
  }

  async function retryOrder(order: MerchOrder) {
    setPending(true);
    setToast(null);
    try {
      const response = await fetch("/api/admin/merch/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: order.id }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setToast({ tone: "error", message: data.error || "Could not send order to provider." });
        return;
      }
      setToast({ tone: "ok", message: "Order sent to provider." });
      loadOrders();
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
      if (editingId === item.id) resetForm();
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
          Add store items with an uploaded photo, sale price, sizes, and hide or delete. Visible to admin
          and owner only.
        </p>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        {toast ? <Banner tone={toast.tone}>{toast.message}</Banner> : null}
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void onSubmit(event)}>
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
          <Field label="Sale price" htmlFor="merch-sale-price" hint="Used when On sale is checked.">
            <input
              id="merch-sale-price"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={salePrice}
              onChange={(event) => setSalePrice(event.target.value)}
            />
          </Field>
          <Field label="Sizes" htmlFor="merch-sizes" hint="Comma-separated. Defaults to S, M, L, XL.">
            <input
              id="merch-sizes"
              className={inputClass}
              value={sizes}
              onChange={(event) => setSizes(event.target.value)}
            />
          </Field>
          <Field label="Upload image" htmlFor="merch-image-file">
            <input
              key={fileInputKey}
              id="merch-image-file"
              type="file"
              accept="image/*"
              className={FILE_INPUT_CLASS}
              onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Image URL (optional)" htmlFor="merch-image" hint="Used when no file is uploaded.">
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
          <Field label="Sort order" htmlFor="merch-sort">
            <input
              id="merch-sort"
              className={inputClass}
              type="number"
              step="1"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-secondary sm:col-span-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-gold"
              checked={onSale}
              onChange={(event) => setOnSale(event.target.checked)}
            />
            On sale
          </label>
          <Field label="Fulfillment" htmlFor="merch-fulfillment">
            <select
              id="merch-fulfillment"
              className={inputClass}
              value={fulfillmentType}
              onChange={(event) => setFulfillmentType(event.target.value as MerchFulfillmentType)}
            >
              <option value="self_ship">Self-Ship</option>
              <option value="pod">Print-on-Demand</option>
              <option value="third_party">Third-Party / Dropship</option>
            </select>
          </Field>
          {fulfillmentType !== "self_ship" ? (
            <>
              <Field label="Provider Name" htmlFor="merch-provider">
                <input
                  id="merch-provider"
                  className={inputClass}
                  value={providerName}
                  onChange={(event) => setProviderName(event.target.value)}
                />
              </Field>
              <Field label="External SKU" htmlFor="merch-sku">
                <input
                  id="merch-sku"
                  className={inputClass}
                  value={externalSku}
                  onChange={(event) => setExternalSku(event.target.value)}
                />
              </Field>
              <Field
                label="HTTPS webhook (optional)"
                htmlFor="merch-webhook"
                hint="Falls back to MERCH_FULFILLMENT_WEBHOOK_URL when blank."
              >
                <input
                  id="merch-webhook"
                  className={inputClass}
                  value={webhookUrl}
                  onChange={(event) => setWebhookUrl(event.target.value)}
                  placeholder="https://"
                />
              </Field>
            </>
          ) : null}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className={primaryButton} disabled={pending}>
              {editingId ? "Save item" : "Add item"}
            </button>
            {editingId ? (
              <button type="button" className={ghostButton} disabled={pending} onClick={resetForm}>
                Cancel edit
              </button>
            ) : null}
          </div>
        </form>

        {loading ? <p className="text-sm text-[#D1D5DB]">Loading merch…</p> : null}
        {!loading && items.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">No merch items yet.</p>
        ) : null}
        <ul className="divide-y divide-white/10 rounded-2xl border border-white/10">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#07070b]/60">
                  {item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-[10px] font-semibold tracking-wide text-[#94A3B8] uppercase">
                      10K
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {item.title}
                    {merchSaleActive(item) ? (
                      <span className="ml-2 inline-flex items-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FF8FA3] uppercase">
                        Sale
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    {money(item.price)}
                    {item.on_sale && item.sale_price_cents != null
                      ? ` · sale ${money(item.sale_price_cents / 100)}`
                      : ""}
                    {" · "}
                    {item.sizes.join(" / ")} · {item.active ? "Live" : "Hidden"} ·{" "}
                    {fulfillmentTypeLabel(item.fulfillment_type)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={ghostButton} disabled={pending} onClick={() => startEdit(item)}>
                  Edit
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() =>
                    void patchItem(item, { active: !item.active }, item.active ? "Item hidden." : "Item is live.")
                  }
                >
                  {item.active ? "Hide" : "Unhide"}
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void toggleSale(item)}
                >
                  {item.on_sale ? "Remove Sale" : "Put on Sale"}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center rounded-full border border-[#E11D2E]/45 px-4 py-2.5 text-sm font-semibold text-[#E11D2E] hover:bg-[#E11D2E]/10 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={pending}
                  onClick={() => void removeItem(item)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>

        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#F3F4F6]">Merch Orders</h3>
          {ordersError ? <Banner tone="error">{ordersError}</Banner> : null}
          {orders.length === 0 && !ordersError ? (
            <p className="text-sm text-[#94A3B8]">No merch orders yet.</p>
          ) : null}
          <ul className="divide-y divide-white/10 rounded-2xl border border-white/10">
            {orders.map((order) => {
              const canRetry =
                order.fulfillment_type !== "self_ship" &&
                (order.fulfillment_status === "pending" || order.fulfillment_status === "failed");
              return (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{order.item_title}</p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {fulfillmentTypeLabel(order.fulfillment_type)}
                      {order.fulfillment_provider ? ` · ${order.fulfillment_provider}` : ""}
                      {order.external_order_id ? ` · ${order.external_order_id}` : ""}
                      {order.selected_option ? ` · ${order.selected_option}` : ""}
                      {order.tracking_number ? ` · ${order.tracking_number}` : ""}
                    </p>
                    {order.fulfillment_error ? (
                      <p className="mt-1 text-xs text-[#FF8FA3]">{order.fulfillment_error}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FF8FA3] uppercase">
                      {fulfillmentStatusLabel(order.fulfillment_status)}
                    </span>
                    {canRetry ? (
                      <button
                        type="button"
                        className={ghostButton}
                        disabled={pending}
                        onClick={() => void retryOrder(order)}
                      >
                        {order.fulfillment_status === "failed" ? "Retry" : "Send to Provider"}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

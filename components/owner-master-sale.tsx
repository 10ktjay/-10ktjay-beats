"use client";

import { Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { money } from "@/lib/format";
import {
  SALE_CATEGORIES,
  type MasterSaleSettings,
  type SaleCategoryId,
  type SiteSettings,
} from "@/lib/site-cms";
import { isSaleActive } from "@/lib/pricing";

export type SaleCatalogItem = {
  id: string;
  title: string;
  price?: number | null;
  active?: boolean;
};

export type SaleCatalog = Record<SaleCategoryId, SaleCatalogItem[]>;

function toDatetimeLocalValue(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string) {
  if (!value.trim()) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

export function OwnerMasterSale({
  settings,
  saleCatalog,
  pending,
  onChange,
  onSave,
}: {
  settings: SiteSettings;
  saleCatalog: SaleCatalog;
  pending: boolean;
  onChange: (next: SiteSettings) => void;
  onSave: (next: SiteSettings) => void;
}) {
  const sale: MasterSaleSettings = {
    enabled: Boolean(settings.master_sale?.enabled),
    mode: settings.master_sale?.mode === "fixed" ? "fixed" : "percent",
    percent_off: Number(settings.master_sale?.percent_off) || 0,
    fixed_price: Number(settings.master_sale?.fixed_price) || 0,
    label: String(settings.master_sale?.label ?? "FLASH SALE"),
    expires_at: String(settings.master_sale?.expires_at ?? ""),
    selected: {
      packages: [...(settings.master_sale?.selected?.packages ?? [])],
      beats: [...(settings.master_sale?.selected?.beats ?? [])],
      packs: [...(settings.master_sale?.selected?.packs ?? [])],
      vault: [...(settings.master_sale?.selected?.vault ?? [])],
      photos: [...(settings.master_sale?.selected?.photos ?? [])],
    },
  };
  const live = isSaleActive(sale);

  function patchSale(patch: Partial<MasterSaleSettings>) {
    const nextSale: MasterSaleSettings = {
      ...sale,
      ...patch,
      selected: { ...sale.selected, ...(patch.selected || {}) },
    };
    onChange({
      ...settings,
      master_sale: nextSale,
    });
  }

  function setSelected(category: SaleCategoryId, ids: string[]) {
    patchSale({
      selected: {
        ...sale.selected,
        [category]: ids,
      },
    });
  }

  function toggleItem(category: SaleCategoryId, id: string) {
    const current = sale.selected[category] ?? [];
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    setSelected(category, next);
  }

  function selectAll(category: SaleCategoryId) {
    setSelected(
      category,
      (saleCatalog[category] ?? []).map((item) => item.id),
    );
  }

  function clearAll(category: SaleCategoryId) {
    setSelected(category, []);
  }

  return (
    <section
      id="master-sale"
      data-testid="owner-master-sale"
      className="scroll-mt-4 space-y-4 rounded-xl border border-[#E11D2E]/35 bg-black/40 p-3 sm:p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Master Sale</p>
          <p className="mt-1 text-sm text-[#D1D5DB]">
            Toggle a timed sale across selected packages, beats, packs, vault releases, and photos. Storefront shows
            strikethrough; checkout uses live DB prices.
          </p>
        </div>
        <span
          className={
            live
              ? "rounded-full border border-[#E11D2E]/50 bg-[#E11D2E]/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#E11D2E] uppercase"
              : "rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#D1D5DB] uppercase"
          }
        >
          {live ? "Active" : "Off"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Sale status">
          <select
            className={inputClass}
            value={sale.enabled ? "on" : "off"}
            onChange={(e) => patchSale({ enabled: e.target.value === "on" })}
          >
            <option value="off">Off</option>
            <option value="on">Active</option>
          </select>
        </Field>
        <Field label="Discount mode">
          <select
            className={inputClass}
            value={sale.mode}
            onChange={(e) => patchSale({ mode: e.target.value === "fixed" ? "fixed" : "percent" })}
          >
            <option value="percent">% off</option>
            <option value="fixed">Fixed sale price</option>
          </select>
        </Field>
        {sale.mode === "percent" ? (
          <Field label="Percent off">
            <input
              className={inputClass}
              type="number"
              min={0}
              max={100}
              step="1"
              value={sale.percent_off}
              onChange={(e) => patchSale({ percent_off: Number(e.target.value) || 0 })}
            />
          </Field>
        ) : (
          <Field label="Fixed sale price">
            <input
              className={inputClass}
              type="number"
              min={0}
              step="0.01"
              value={sale.fixed_price}
              onChange={(e) => patchSale({ fixed_price: Number(e.target.value) || 0 })}
            />
          </Field>
        )}
        <Field label="Sale label">
          <input
            className={inputClass}
            value={sale.label}
            onChange={(e) => patchSale({ label: e.target.value })}
            placeholder="FLASH SALE"
          />
        </Field>
        <Field label="Expires at (optional)">
          <input
            className={inputClass}
            type="datetime-local"
            value={toDatetimeLocalValue(sale.expires_at)}
            onChange={(e) => patchSale({ expires_at: fromDatetimeLocalValue(e.target.value) })}
          />
        </Field>
      </div>

      <div className="space-y-4">
        {SALE_CATEGORIES.map((category) => {
          const items = saleCatalog[category.id] ?? [];
          const selected = new Set(sale.selected[category.id] ?? []);
          return (
            <div key={category.id} className="rounded-lg border border-white/10 bg-[#0D0D0D]/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#F3F4F6]">
                  {category.label}{" "}
                  <span className="text-xs font-normal text-[#D1D5DB]">
                    ({selected.size}/{items.length} selected)
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className={ghostButton} onClick={() => selectAll(category.id)}>
                    Select all
                  </button>
                  <button type="button" className={ghostButton} onClick={() => clearAll(category.id)}>
                    Clear
                  </button>
                </div>
              </div>
              {items.length === 0 ? (
                <p className="mt-2 text-xs text-[#D1D5DB]">No {category.label.toLowerCase()} yet.</p>
              ) : (
                <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
                  {items.map((item) => (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm text-[#E5E7EB] hover:bg-white/5">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#E11D2E]"
                          checked={selected.has(item.id)}
                          onChange={() => toggleItem(category.id, item.id)}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {item.title}
                          {item.active === false ? (
                            <span className="ms-1 text-[11px] text-[#94A3B8]">(draft/off)</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-xs text-[#D1D5DB]">
                          {item.price != null && Number(item.price) > 0 ? money(Number(item.price)) : "—"}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className={primaryButton}
        disabled={pending}
        onClick={() =>
          onSave({
            ...settings,
            master_sale: sale,
          })
        }
      >
        Save master sale
      </button>
    </section>
  );
}

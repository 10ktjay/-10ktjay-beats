"use client";

import { OccSubPanel, OccSubTabBar } from "@/components/occ-sub-tabs";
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

const SALE_CATEGORY_IDS = new Set<SaleCategoryId>(SALE_CATEGORIES.map((c) => c.id));

export function isSaleCategoryId(value: string | null | undefined): value is SaleCategoryId {
  return Boolean(value && SALE_CATEGORY_IDS.has(value as SaleCategoryId));
}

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
  category,
  onCategoryChange,
}: {
  settings: SiteSettings;
  saleCatalog: SaleCatalog;
  pending: boolean;
  onChange: (next: SiteSettings) => void;
  onSave: (next: SiteSettings) => void;
  /** Controlled category pill; defaults to packages when omitted. */
  category?: SaleCategoryId;
  onCategoryChange?: (next: SaleCategoryId) => void;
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
  const activeCategory: SaleCategoryId =
    category && isSaleCategoryId(category) ? category : "packages";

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

  function setSelected(cat: SaleCategoryId, ids: string[]) {
    patchSale({
      selected: {
        ...sale.selected,
        [cat]: ids,
      },
    });
  }

  function toggleItem(cat: SaleCategoryId, id: string) {
    const current = sale.selected[cat] ?? [];
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    setSelected(cat, next);
  }

  function selectAll(cat: SaleCategoryId) {
    setSelected(
      cat,
      (saleCatalog[cat] ?? []).map((item) => item.id),
    );
  }

  function clearAll(cat: SaleCategoryId) {
    setSelected(cat, []);
  }

  const categoryTabs = SALE_CATEGORIES.map((cat) => {
    const items = saleCatalog[cat.id] ?? [];
    const selectedCount = (sale.selected[cat.id] ?? []).length;
    return {
      id: cat.id,
      label: cat.label,
      badge: `${selectedCount}/${items.length}`,
    };
  });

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

      <div className="space-y-3">
        <OccSubTabBar
          aria-label="Master sale categories"
          size="sm"
          items={categoryTabs}
          value={activeCategory}
          onChange={(id) => onCategoryChange?.(id as SaleCategoryId)}
        />

        {SALE_CATEGORIES.map((cat) => {
          const items = saleCatalog[cat.id] ?? [];
          const selected = new Set(sale.selected[cat.id] ?? []);
          return (
            <OccSubPanel key={cat.id} when={cat.id} active={activeCategory}>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#F3F4F6]">
                    {cat.label}{" "}
                    <span className="text-xs font-normal text-[#D1D5DB]">
                      ({selected.size}/{items.length} selected)
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={ghostButton} onClick={() => selectAll(cat.id)}>
                      Select all
                    </button>
                    <button type="button" className={ghostButton} onClick={() => clearAll(cat.id)}>
                      Clear
                    </button>
                  </div>
                </div>
                {items.length === 0 ? (
                  <p className="mt-2 text-xs text-[#D1D5DB]">No {cat.label.toLowerCase()} yet.</p>
                ) : (
                  <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
                    {items.map((item) => (
                      <li key={item.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm text-[#E5E7EB] hover:bg-white/5">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#E11D2E]"
                            checked={selected.has(item.id)}
                            onChange={() => toggleItem(cat.id, item.id)}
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
            </OccSubPanel>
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

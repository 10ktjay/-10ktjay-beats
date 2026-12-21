"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { UploadsPanel } from "@/components/admin/uploads-panel";
import { OwnerMasterSale, type SaleCatalog } from "@/components/owner-master-sale";
import { OwnerMediaPreviews } from "@/components/owner-media-previews";
import { OwnerNewsletterBroadcast } from "@/components/owner-newsletter-broadcast";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { money } from "@/lib/format";
import type {
  FaqRow,
  PromoRow,
  ServicePackageRow,
  SiteSection,
  SiteSettings,
} from "@/lib/site-cms";
import { DEFAULT_SITE_SETTINGS, mergeMasterSale, mergeSettings } from "@/lib/site-cms";

type TabId =
  | "pricing"
  | "beats"
  | "media"
  | "homepage"
  | "faq"
  | "ops"
  | "newsletter"
  | "legal";

type BeatRow = {
  id: string;
  title: string;
  genre?: string | null;
  bpm?: number | null;
  key?: string | null;
  price_basic?: number | null;
  price_premium?: number | null;
  price_exclusive?: number | null;
  is_published?: boolean | null;
  created_at?: string;
};

type BookingRow = {
  id: string;
  client_name?: string | null;
  email?: string | null;
  project_title?: string | null;
  package_name?: string | null;
  status?: string | null;
  rush?: boolean | null;
  payment?: string | null;
  quoted_price_cents?: number | null;
  due_today_cents?: number | null;
  created_at?: string;
  attestation_hash?: string | null;
};

type OrderRow = {
  id: string;
  order_number?: string | null;
  items?: unknown;
  total_amount?: number | null;
  status?: string | null;
  created_at?: string;
  user_id?: string | null;
};

const TABS: Array<{ id: TabId; label: string; shortLabel?: string }> = [
  { id: "newsletter", label: "Newsletter Broadcast", shortLabel: "Newsletter" },
  { id: "pricing", label: "Pricing & Packages", shortLabel: "Pricing" },
  { id: "beats", label: "Beats & Vault", shortLabel: "Beats" },
  { id: "media", label: "Media Previews", shortLabel: "Media" },
  { id: "homepage", label: "Homepage & Sections", shortLabel: "Homepage" },
  { id: "faq", label: "FAQ Manager", shortLabel: "FAQ" },
  { id: "ops", label: "Promos & Orders", shortLabel: "Orders" },
  { id: "legal", label: "Legal & Email", shortLabel: "Legal" },
];

const TAB_IDS = new Set<TabId>(TABS.map((item) => item.id));

function isTabId(value: string | null | undefined): value is TabId {
  return Boolean(value && TAB_IDS.has(value as TabId));
}

/** Prefer ?tab= / #tab= / #newsletter-style hash; otherwise Newsletter Broadcast. */
function tabFromLocation(): TabId {
  if (typeof window === "undefined") return "newsletter";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("tab") || params.get("occ");
    if (isTabId(fromQuery)) return fromQuery;

    const rawHash = window.location.hash.replace(/^#/, "").trim();
    if (!rawHash) return "newsletter";
    const hashParams = new URLSearchParams(rawHash.includes("=") ? rawHash : `tab=${rawHash}`);
    const fromHash = hashParams.get("tab") || hashParams.get("occ") || rawHash;
    if (isTabId(fromHash)) return fromHash;
  } catch {
    /* ignore */
  }
  return "newsletter";
}

function swapOrder<T extends { sort_order: number }>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  const a = next[index];
  const b = next[target];
  next[index] = { ...b, sort_order: a.sort_order };
  next[target] = { ...a, sort_order: b.sort_order };
  return next.map((item, i) => ({ ...item, sort_order: i }));
}

export function OwnerCommandCenter() {
  const [tab, setTab] = useState<TabId>("newsletter");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const [packages, setPackages] = useState<ServicePackageRow[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sections, setSections] = useState<SiteSection[]>([]);
  const [faqs, setFaqs] = useState<FaqRow[]>([]);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [beats, setBeats] = useState<BeatRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [saleCatalog, setSaleCatalog] = useState<SaleCatalog>({
    packages: [],
    beats: [],
    packs: [],
    vault: [],
    photos: [],
  });
  const [pending, setPending] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [newPkg, setNewPkg] = useState({
    id: "",
    name: "",
    category: "mix",
    summary: "",
    price: "100",
    days: "2",
    daysMax: "",
    rush: "35",
    includes: "",
  });
  const [newFaq, setNewFaq] = useState({ question: "", answer: "" });
  const [newPromo, setNewPromo] = useState({ code: "", label: "", percent_off: "20" });

  const flash = useCallback((tone: "ok" | "error", message: string) => {
    setToast({ tone, message });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/owner/cms");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        packages?: ServicePackageRow[];
        settings?: SiteSettings;
        sections?: SiteSection[];
        faqs?: FaqRow[];
        promos?: PromoRow[];
        beats?: BeatRow[];
        bookings?: BookingRow[];
        orders?: OrderRow[];
        saleCatalog?: SaleCatalog;
      } | null;
      if (!response.ok || !data?.ok) {
        flash("error", data?.error ?? "Could not load Owner Command Center.");
        return;
      }
      setPackages(data.packages ?? []);
      const nextSettings = mergeSettings(data.settings ?? DEFAULT_SITE_SETTINGS);
      setSettings(nextSettings);
      settingsRef.current = nextSettings;
      setSections(data.sections ?? []);
      setFaqs(data.faqs ?? []);
      setPromos(data.promos ?? []);
      setBeats(data.beats ?? []);
      setBookings(data.bookings ?? []);
      setOrders(data.orders ?? []);
      setSaleCatalog(
        data.saleCatalog ?? {
          packages: [],
          beats: [],
          packs: [],
          vault: [],
          photos: [],
        },
      );
    } catch {
      flash("error", "Owner CMS unreachable.");
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || tab !== "pricing") return;
    if (typeof window === "undefined") return;
    if (window.location.hash.replace(/^#/, "") !== "master-sale") return;
    const node = document.getElementById("master-sale");
    if (node) node.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [loading, tab]);

  useEffect(() => {
    const apply = () => setTab(tabFromLocation());
    apply();
    window.addEventListener("hashchange", apply);
    window.addEventListener("popstate", apply);
    return () => {
      window.removeEventListener("hashchange", apply);
      window.removeEventListener("popstate", apply);
    };
  }, []);

  function selectTab(next: TabId) {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* ignore */
    }
  }

  const sortedPackages = useMemo(
    () => [...packages].sort((a, b) => a.sort_order - b.sort_order),
    [packages],
  );
  const sortedFaqs = useMemo(() => [...faqs].sort((a, b) => a.sort_order - b.sort_order), [faqs]);
  const sortedSections = useMemo(
    () => [...sections].sort((a, b) => a.sort_order - b.sort_order),
    [sections],
  );

  async function saveSettings(next: SiteSettings, options?: { reset?: boolean; okMessage?: string }) {
    const reset = Boolean(options?.reset);
    setPending(true);
    const previous = settingsRef.current;
    const payload = mergeSettings(next);
    if (!reset) {
      setSettings(payload);
      settingsRef.current = payload;
    }
    try {
      const response = await fetch("/api/owner/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { reset: true } : { settings: payload }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        settings?: SiteSettings;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setSettings(previous);
        settingsRef.current = previous;
        flash("error", data?.error ?? "Could not save settings to site_settings.");
        return;
      }
      const saved = mergeSettings(data.settings ?? payload);
      setSettings(saved);
      settingsRef.current = saved;
      flash(
        "ok",
        reset
          ? "Settings reset to defaults."
          : options?.okMessage ?? "Saved to site_settings (id=main).",
      );
    } catch {
      setSettings(previous);
      settingsRef.current = previous;
      flash("error", "Settings save failed — check network / owner session.");
    } finally {
      setPending(false);
    }
  }

  async function patchPackage(id: string, patch: Partial<ServicePackageRow>) {
    const previous = packages;
    setPackages((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    try {
      const response = await fetch(`/api/owner/packages/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        package?: ServicePackageRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setPackages(previous);
        flash("error", data?.error ?? "Package update failed.");
        return;
      }
      if (data.package) {
        setPackages((rows) => rows.map((row) => (row.id === id ? data.package! : row)));
      }
      flash("ok", "Package updated.");
    } catch {
      setPackages(previous);
      flash("error", "Package update failed.");
    }
  }

  async function reorderPackages(index: number, direction: -1 | 1) {
    const next = swapOrder(sortedPackages, index, direction);
    setPackages(next);
    await Promise.all(
      next.map((pkg, i) =>
        fetch(`/api/owner/packages/${encodeURIComponent(pkg.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: i }),
        }),
      ),
    );
    flash("ok", "Package order saved.");
  }

  async function createPackage(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await fetch("/api/owner/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newPkg.id,
          name: newPkg.name,
          category: newPkg.category,
          summary: newPkg.summary,
          price: Number(newPkg.price),
          days: Number(newPkg.days),
          daysMax: newPkg.daysMax || null,
          rush: Number(newPkg.rush),
          includes: newPkg.includes
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
          is_active: true,
          is_popular: false,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        package?: ServicePackageRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.package) {
        flash("error", data?.error ?? "Could not create package.");
        return;
      }
      setPackages((rows) => [...rows, data.package!]);
      setNewPkg({
        id: "",
        name: "",
        category: "mix",
        summary: "",
        price: "100",
        days: "2",
        daysMax: "",
        rush: "35",
        includes: "",
      });
      flash("ok", "Package created.");
    } catch {
      flash("error", "Package create failed.");
    } finally {
      setPending(false);
    }
  }

  async function deletePackage(id: string) {
    if (!window.confirm(`Delete package “${id}”?`)) return;
    const previous = packages;
    setPackages((rows) => rows.filter((row) => row.id !== id));
    const response = await fetch(`/api/owner/packages/${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setPackages(previous);
      flash("error", data?.error ?? "Delete failed.");
      return;
    }
    flash("ok", "Package deleted.");
  }

  async function saveSections(next: SiteSection[], reset = false) {
    const previous = sections;
    if (!reset) setSections(next);
    try {
      const response = await fetch("/api/owner/sections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { reset: true } : { sections: next }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        sections?: SiteSection[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setSections(previous);
        flash("error", data?.error ?? "Section update failed.");
        return;
      }
      setSections(data.sections ?? next);
      flash("ok", reset ? "Sections reset to defaults." : "Sections saved.");
    } catch {
      setSections(previous);
      flash("error", "Section update failed.");
    }
  }

  async function createFaq(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await fetch("/api/owner/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newFaq),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        faq?: FaqRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.faq) {
        flash("error", data?.error ?? "FAQ create failed.");
        return;
      }
      setFaqs((rows) => [...rows, data.faq!]);
      setNewFaq({ question: "", answer: "" });
      flash("ok", "FAQ added.");
    } catch {
      flash("error", "FAQ create failed.");
    } finally {
      setPending(false);
    }
  }

  async function patchFaq(id: string, patch: Partial<FaqRow>) {
    const previous = faqs;
    setFaqs((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    const response = await fetch(`/api/owner/faqs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; faq?: FaqRow; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setFaqs(previous);
      flash("error", data?.error ?? "FAQ update failed.");
      return;
    }
    if (data.faq) setFaqs((rows) => rows.map((row) => (row.id === id ? data.faq! : row)));
    flash("ok", "FAQ updated.");
  }

  async function reorderFaqs(index: number, direction: -1 | 1) {
    const next = swapOrder(sortedFaqs, index, direction);
    setFaqs(next);
    await Promise.all(
      next.map((faq, i) =>
        fetch(`/api/owner/faqs/${encodeURIComponent(faq.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: i }),
        }),
      ),
    );
    flash("ok", "FAQ order saved.");
  }

  async function deleteFaq(id: string) {
    if (!window.confirm("Delete this FAQ?")) return;
    const previous = faqs;
    setFaqs((rows) => rows.filter((row) => row.id !== id));
    const response = await fetch(`/api/owner/faqs/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) {
      setFaqs(previous);
      flash("error", "FAQ delete failed.");
      return;
    }
    flash("ok", "FAQ deleted.");
  }

  async function createPromo(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await fetch("/api/owner/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newPromo.code,
          label: newPromo.label || newPromo.code,
          percent_off: Number(newPromo.percent_off) || null,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        promo?: PromoRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.promo) {
        flash("error", data?.error ?? "Promo create failed.");
        return;
      }
      setPromos((rows) => [data.promo!, ...rows]);
      setNewPromo({ code: "", label: "", percent_off: "20" });
      flash("ok", "Promo saved.");
    } catch {
      flash("error", "Promo create failed.");
    } finally {
      setPending(false);
    }
  }

  async function togglePromo(id: string, is_active: boolean) {
    const previous = promos;
    setPromos((rows) => rows.map((row) => (row.id === id ? { ...row, is_active } : row)));
    const response = await fetch(`/api/owner/promos/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active }),
    });
    if (!response.ok) {
      setPromos(previous);
      flash("error", "Promo toggle failed.");
      return;
    }
    flash("ok", is_active ? "Promo active." : "Promo disabled.");
  }

  async function patchBooking(id: string, status: string) {
    const previous = bookings;
    setBookings((rows) => rows.map((row) => (row.id === id ? { ...row, status } : row)));
    const response = await fetch(`/api/owner/bookings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      setBookings(previous);
      flash("error", "Booking update failed.");
      return;
    }
    flash("ok", "Booking status updated.");
  }

  async function patchOrder(id: string, status: string) {
    const previous = orders;
    setOrders((rows) => rows.map((row) => (row.id === id ? { ...row, status } : row)));
    const response = await fetch(`/api/owner/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      setOrders(previous);
      flash("error", "Order update failed.");
      return;
    }
    flash("ok", "Order status updated.");
  }

  async function patchBeat(id: string, patch: Partial<BeatRow>) {
    const previous = beats;
    setBeats((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    const response = await fetch(`/api/owner/beats/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      setBeats(previous);
      flash("error", "Beat update failed.");
      return;
    }
    flash("ok", "Beat updated.");
  }

  return (
    <section className="card-surface overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl">
      <div className="border-b border-white/10 px-4 py-4 sm:px-5">
        <p className="text-[10px] font-bold tracking-[0.2em] text-[#C81D48] uppercase">Owner only</p>
        <h2 className="mt-1 font-display text-2xl font-semibold text-[#F3F4F6]">Owner Command Center</h2>
        <p className="mt-1 text-sm text-[#D1D5DB]">
          Live control for packages, beats, media, homepage, FAQ, promos, orders, and legal defaults.
        </p>
      </div>

      <div className="border-b border-white/10 px-3 py-2.5">
        <div className="-mx-1 flex flex-wrap gap-1.5 sm:flex-nowrap sm:overflow-x-auto sm:pb-0.5 sm:pe-3 [scrollbar-width:thin]">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              title={item.label}
              className={
                tab === item.id
                  ? "shrink-0 rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white"
                  : "shrink-0 rounded-full border border-white/12 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#D1D5DB] hover:border-[#C81D48]/40"
              }
            >
              <span className="sm:hidden">{item.shortLabel ?? item.label}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
          {/* Trailing spacer so the last tab isn't clipped when the strip scrolls */}
          <span className="hidden w-3 shrink-0 sm:block" aria-hidden="true" />
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {toast ? <Banner tone={toast.tone}>{toast.message}</Banner> : null}
        {loading ? <p className="text-sm text-[#D1D5DB]">Loading command center…</p> : null}

        {!loading && tab === "pricing" ? (
          <div className="space-y-5">
            {/* Master Sale first — always visible at top of Pricing & Packages */}
            <OwnerMasterSale
              settings={{
                ...settings,
                master_sale: mergeMasterSale(settings.master_sale),
              }}
              saleCatalog={saleCatalog}
              pending={pending}
              onChange={(next) => {
                const normalized = mergeSettings(next);
                setSettings(normalized);
                settingsRef.current = normalized;
              }}
              onSave={(next) =>
                void saveSettings(next, { okMessage: "Master sale saved to site_settings.settings.master_sale." })
              }
            />

            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <p className="mb-3 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">
                License defaults
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ["license_basic", "Basic lease"],
                    ["license_premium", "Premium lease"],
                    ["license_exclusive", "Exclusive"],
                    ["mastering_addon", "Mastering add-on"],
                    ["multi_beat_discount_pct", "Multi-beat discount %"],
                  ] as const
                ).map(([key, label]) => (
                  <Field key={key} label={label}>
                    <input
                      className={inputClass}
                      type="number"
                      step="0.01"
                      value={settings[key]}
                      onChange={(event) => {
                        const value = Number(event.target.value) || 0;
                        setSettings((prev) => {
                          const next = { ...prev, [key]: value };
                          settingsRef.current = next;
                          return next;
                        });
                      }}
                      onBlur={() =>
                        void saveSettings(settingsRef.current, {
                          okMessage: "License defaults saved to site_settings.",
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
              <button
                type="button"
                className={`${primaryButton} mt-3`}
                disabled={pending}
                onClick={() =>
                  void saveSettings(settingsRef.current, {
                    okMessage: "License defaults saved to site_settings.",
                  })
                }
              >
                Save license defaults
              </button>
            </div>

            <form onSubmit={createPackage} className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Add package</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="ID">
                  <input className={inputClass} value={newPkg.id} onChange={(e) => setNewPkg((p) => ({ ...p, id: e.target.value }))} placeholder="remote-drop" required />
                </Field>
                <Field label="Name">
                  <input className={inputClass} value={newPkg.name} onChange={(e) => setNewPkg((p) => ({ ...p, name: e.target.value }))} required />
                </Field>
                <Field label="Category">
                  <select className={inputClass} value={newPkg.category} onChange={(e) => setNewPkg((p) => ({ ...p, category: e.target.value }))}>
                    <option value="mix">mix</option>
                    <option value="video">video</option>
                    <option value="bundle">bundle</option>
                  </select>
                </Field>
                <Field label="Price">
                  <input className={inputClass} type="number" value={newPkg.price} onChange={(e) => setNewPkg((p) => ({ ...p, price: e.target.value }))} />
                </Field>
                <Field label="Days">
                  <input className={inputClass} type="number" value={newPkg.days} onChange={(e) => setNewPkg((p) => ({ ...p, days: e.target.value }))} />
                </Field>
                <Field label="Days max">
                  <input className={inputClass} type="number" value={newPkg.daysMax} onChange={(e) => setNewPkg((p) => ({ ...p, daysMax: e.target.value }))} />
                </Field>
                <Field label="Rush fee">
                  <input className={inputClass} type="number" value={newPkg.rush} onChange={(e) => setNewPkg((p) => ({ ...p, rush: e.target.value }))} />
                </Field>
              </div>
              <Field label="Summary">
                <input className={inputClass} value={newPkg.summary} onChange={(e) => setNewPkg((p) => ({ ...p, summary: e.target.value }))} />
              </Field>
              <Field label="Includes (one per line)">
                <textarea className={inputClass} rows={3} value={newPkg.includes} onChange={(e) => setNewPkg((p) => ({ ...p, includes: e.target.value }))} />
              </Field>
              <button type="submit" className={primaryButton} disabled={pending}>
                Create package
              </button>
            </form>

            <ul className="space-y-3">
              {sortedPackages.map((pkg, index) => (
                <li key={pkg.id} className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#F3F4F6]">
                        {pkg.name}{" "}
                        <span className="text-xs font-normal text-[#D1D5DB]">
                          ({pkg.id} · {pkg.category})
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#D1D5DB]">
                        {money(pkg.price)} · {pkg.days}
                        {pkg.daysMax ? `–${pkg.daysMax}` : ""} days · rush {money(pkg.rush)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" className={ghostButton} onClick={() => void reorderPackages(index, -1)}>
                        Up
                      </button>
                      <button type="button" className={ghostButton} onClick={() => void reorderPackages(index, 1)}>
                        Down
                      </button>
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => void patchPackage(pkg.id, { is_popular: !pkg.is_popular })}
                      >
                        {pkg.is_popular ? "Unpopular" : "POPULAR"}
                      </button>
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => void patchPackage(pkg.id, { is_active: !pkg.is_active })}
                      >
                        {pkg.is_active ? "Active" : "Off"}
                      </button>
                      <button type="button" className={ghostButton} onClick={() => void deletePackage(pkg.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      className={inputClass}
                      defaultValue={pkg.name}
                      onBlur={(e) => {
                        if (e.target.value !== pkg.name) void patchPackage(pkg.id, { name: e.target.value });
                      }}
                    />
                    <input
                      className={inputClass}
                      type="number"
                      defaultValue={pkg.price}
                      onBlur={(e) => void patchPackage(pkg.id, { price: Number(e.target.value) })}
                    />
                    <input
                      className={inputClass}
                      type="number"
                      defaultValue={pkg.rush}
                      onBlur={(e) => void patchPackage(pkg.id, { rush: Number(e.target.value) })}
                    />
                    <input
                      className={inputClass}
                      defaultValue={pkg.summary}
                      onBlur={(e) => {
                        if (e.target.value !== pkg.summary) void patchPackage(pkg.id, { summary: e.target.value });
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!loading && tab === "beats" ? (
          <div className="space-y-5">
            <UploadsPanel hideMediaPreviews />
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Catalog beats</p>
              <ul className="space-y-2">
                {beats.map((beat) => (
                  <li key={beat.id} className="space-y-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-[#F3F4F6]">{beat.title}</p>
                        <p className="text-xs text-[#D1D5DB]">
                          {beat.genre ?? "—"} · {beat.bpm ?? "—"} BPM · {beat.key ?? "—"}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => void patchBeat(beat.id, { is_published: !beat.is_published })}
                      >
                        {beat.is_published ? "Published" : "Archived"}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <Field label="Basic">
                        <input
                          className={inputClass}
                          type="number"
                          step="0.01"
                          defaultValue={Number(beat.price_basic ?? 0)}
                          onBlur={(e) => {
                            const value = Number(e.target.value) || 0;
                            if (value !== Number(beat.price_basic ?? 0)) {
                              void patchBeat(beat.id, { price_basic: value });
                            }
                          }}
                        />
                      </Field>
                      <Field label="Premium">
                        <input
                          className={inputClass}
                          type="number"
                          step="0.01"
                          defaultValue={Number(beat.price_premium ?? 0)}
                          onBlur={(e) => {
                            const value = Number(e.target.value) || 0;
                            if (value !== Number(beat.price_premium ?? 0)) {
                              void patchBeat(beat.id, { price_premium: value });
                            }
                          }}
                        />
                      </Field>
                      <Field label="Exclusive">
                        <input
                          className={inputClass}
                          type="number"
                          step="0.01"
                          defaultValue={Number(beat.price_exclusive ?? 0)}
                          onBlur={(e) => {
                            const value = Number(e.target.value) || 0;
                            if (value !== Number(beat.price_exclusive ?? 0)) {
                              void patchBeat(beat.id, { price_exclusive: value });
                            }
                          }}
                        />
                      </Field>
                    </div>
                  </li>
                ))}
                {!beats.length ? <p className="text-sm text-[#D1D5DB]">No beats in Supabase yet — upload above.</p> : null}
              </ul>
            </div>
          </div>
        ) : null}

        {!loading && tab === "media" ? <OwnerMediaPreviews compact /> : null}

        {!loading && tab === "homepage" ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Hero headline">
                <input
                  className={inputClass}
                  value={settings.hero_headline}
                  onChange={(e) => setSettings((s) => ({ ...s, hero_headline: e.target.value }))}
                />
              </Field>
              <Field label="Hero CTA">
                <input
                  className={inputClass}
                  value={settings.hero_cta}
                  onChange={(e) => setSettings((s) => ({ ...s, hero_cta: e.target.value }))}
                />
              </Field>
              <Field label="Hero subheadline">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={settings.hero_subheadline}
                  onChange={(e) => setSettings((s) => ({ ...s, hero_subheadline: e.target.value }))}
                />
              </Field>
              <Field label="Newsletter title">
                <input
                  className={inputClass}
                  value={settings.newsletter_title}
                  onChange={(e) => setSettings((s) => ({ ...s, newsletter_title: e.target.value }))}
                />
              </Field>
              <Field label="Newsletter body">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={settings.newsletter_body}
                  onChange={(e) => setSettings((s) => ({ ...s, newsletter_body: e.target.value }))}
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryButton}
                disabled={pending}
                onClick={() => void saveSettings(settings, { okMessage: "Homepage settings saved." })}
              >
                Save homepage copy
              </button>
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  if (window.confirm("Reset section order & visibility to defaults?")) void saveSections([], true);
                }}
              >
                Reset sections to defaults
              </button>
            </div>
            <ul className="space-y-2">
              {sortedSections.map((section, index) => (
                <li key={section.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                  <div>
                    <p className="font-medium text-[#F3F4F6]">{section.label}</p>
                    <p className="text-xs text-[#D1D5DB]">{section.id}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => {
                        const next = swapOrder(sortedSections, index, -1);
                        void saveSections(next);
                      }}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => {
                        const next = swapOrder(sortedSections, index, 1);
                        void saveSections(next);
                      }}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => {
                        const next = sortedSections.map((row) =>
                          row.id === section.id ? { ...row, is_visible: !row.is_visible } : row,
                        );
                        void saveSections(next);
                      }}
                    >
                      {section.is_visible ? "Visible" : "Hidden"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!loading && tab === "faq" ? (
          <div className="space-y-4">
            <form onSubmit={createFaq} className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3">
              <Field label="Question">
                <input className={inputClass} value={newFaq.question} onChange={(e) => setNewFaq((f) => ({ ...f, question: e.target.value }))} required />
              </Field>
              <Field label="Answer">
                <textarea className={inputClass} rows={3} value={newFaq.answer} onChange={(e) => setNewFaq((f) => ({ ...f, answer: e.target.value }))} required />
              </Field>
              <button type="submit" className={primaryButton} disabled={pending}>
                Add FAQ
              </button>
            </form>
            <ul className="space-y-3">
              {sortedFaqs.map((faq, index) => (
                <li key={faq.id} className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    <button type="button" className={ghostButton} onClick={() => void reorderFaqs(index, -1)}>
                      Up
                    </button>
                    <button type="button" className={ghostButton} onClick={() => void reorderFaqs(index, 1)}>
                      Down
                    </button>
                    <button type="button" className={ghostButton} onClick={() => void patchFaq(faq.id, { is_active: !faq.is_active })}>
                      {faq.is_active ? "Active" : "Off"}
                    </button>
                    <button type="button" className={ghostButton} onClick={() => void deleteFaq(faq.id)}>
                      Delete
                    </button>
                  </div>
                  <input
                    className={inputClass}
                    defaultValue={faq.question}
                    onBlur={(e) => {
                      if (e.target.value !== faq.question) void patchFaq(faq.id, { question: e.target.value });
                    }}
                  />
                  <textarea
                    className={`${inputClass} mt-2`}
                    rows={3}
                    defaultValue={faq.answer}
                    onBlur={(e) => {
                      if (e.target.value !== faq.answer) void patchFaq(faq.id, { answer: e.target.value });
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!loading && tab === "ops" ? (
          <div className="space-y-5">
            <form onSubmit={createPromo} className="grid gap-2 rounded-xl border border-white/10 bg-black/30 p-3 sm:grid-cols-4">
              <Field label="Code">
                <input className={inputClass} value={newPromo.code} onChange={(e) => setNewPromo((p) => ({ ...p, code: e.target.value }))} required />
              </Field>
              <Field label="Label">
                <input className={inputClass} value={newPromo.label} onChange={(e) => setNewPromo((p) => ({ ...p, label: e.target.value }))} />
              </Field>
              <Field label="% off">
                <input className={inputClass} type="number" value={newPromo.percent_off} onChange={(e) => setNewPromo((p) => ({ ...p, percent_off: e.target.value }))} />
              </Field>
              <div className="flex items-end">
                <button type="submit" className={primaryButton} disabled={pending}>
                  Save promo
                </button>
              </div>
            </form>
            <ul className="space-y-2">
              {promos.map((promo) => (
                <li key={promo.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                  <p className="text-sm text-[#F3F4F6]">
                    <span className="font-semibold">{promo.code}</span> — {promo.label || "Promo"}
                    {promo.percent_off != null ? ` · ${promo.percent_off}%` : ""}
                    {promo.amount_off != null ? ` · $${promo.amount_off}` : ""}
                  </p>
                  <button type="button" className={ghostButton} onClick={() => void togglePromo(promo.id, !promo.is_active)}>
                    {promo.is_active ? "Active" : "Off"}
                  </button>
                </li>
              ))}
            </ul>

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Bookings</p>
              <ul className="space-y-2">
                {bookings.map((booking) => (
                  <li key={booking.id} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-[#D1D5DB]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-[#F3F4F6]">
                          {booking.client_name ?? "Client"} · {booking.package_name ?? "Package"}
                        </p>
                        <p className="text-xs">
                          {booking.email} · DOB owner-only (masked) · attests{" "}
                          {booking.attestation_hash ? `${String(booking.attestation_hash).slice(0, 8)}…` : "—"}
                        </p>
                        <p className="text-xs">
                          Due {booking.due_today_cents != null ? money(booking.due_today_cents / 100) : "—"} ·{" "}
                          {booking.payment ?? "—"} · {booking.created_at ? new Date(booking.created_at).toLocaleString() : ""}
                        </p>
                      </div>
                      <select
                        className={inputClass}
                        value={booking.status ?? "pending"}
                        onChange={(e) => void patchBooking(booking.id, e.target.value)}
                      >
                        {["pending", "confirmed", "in_progress", "delivered", "cancelled"].map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
                {!bookings.length ? <p className="text-sm text-[#D1D5DB]">No bookings yet.</p> : null}
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Orders</p>
              <ul className="space-y-2">
                {orders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm">
                    <div className="text-[#D1D5DB]">
                      <p className="font-medium text-[#F3F4F6]">#{order.order_number ?? order.id.slice(0, 8)}</p>
                      <p className="text-xs">
                        {order.total_amount != null ? money(Number(order.total_amount)) : "—"} ·{" "}
                        {order.created_at ? new Date(order.created_at).toLocaleString() : ""}
                      </p>
                    </div>
                    <select
                      className={inputClass}
                      value={order.status ?? "pending"}
                      onChange={(e) => void patchOrder(order.id, e.target.value)}
                    >
                      {["pending", "paid", "fulfilled", "refunded", "cancelled"].map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
                {!orders.length ? <p className="text-sm text-[#D1D5DB]">No orders yet.</p> : null}
              </ul>
            </div>
            <p className="text-xs text-[#D1D5DB]">
              License / split-sheet links and Resend delivery status appear on fulfilled orders in{" "}
              <Link href="/admin" className="text-[#C81D48] hover:underline">
                /admin
              </Link>{" "}
              when Stripe + Resend are live.
            </p>
          </div>
        ) : null}

        {!loading && tab === "newsletter" ? <OwnerNewsletterBroadcast /> : null}

        {!loading && tab === "legal" ? (
          <div className="space-y-3">
            <Field label="Licensor legal entity">
              <input
                className={inputClass}
                value={settings.legal_entity}
                onChange={(e) => setSettings((s) => ({ ...s, legal_entity: e.target.value }))}
              />
            </Field>
            <Field label="DBA / p/k/a">
              <input
                className={inputClass}
                value={settings.legal_dba}
                onChange={(e) => setSettings((s) => ({ ...s, legal_dba: e.target.value }))}
              />
            </Field>
            <Field label="Reply-to / booking email">
              <input
                className={inputClass}
                value={settings.reply_email}
                onChange={(e) => setSettings((s) => ({ ...s, reply_email: e.target.value }))}
              />
            </Field>
            <Field label="Owner notification email">
              <input
                className={inputClass}
                value={settings.notify_email}
                onChange={(e) => setSettings((s) => ({ ...s, notify_email: e.target.value }))}
              />
            </Field>
            <Field label="Terms / consent copy">
              <textarea
                className={inputClass}
                rows={4}
                value={settings.terms_consent_copy}
                onChange={(e) => setSettings((s) => ({ ...s, terms_consent_copy: e.target.value }))}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryButton}
                disabled={pending}
                onClick={() => void saveSettings(settings, { okMessage: "Legal & email settings saved." })}
              >
                Save legal & email
              </button>
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  if (window.confirm("Reset all site settings to defaults?")) {
                    void saveSettings(DEFAULT_SITE_SETTINGS, { reset: true });
                  }
                }}
              >
                Reset settings to defaults
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

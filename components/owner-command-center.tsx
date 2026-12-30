"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { UploadsPanel } from "@/components/admin/uploads-panel";
import { OwnerAssistant } from "@/components/owner-assistant";
import { OwnerAuditLogs } from "@/components/owner-audit-logs";
import { OwnerDonations } from "@/components/owner-donations";
import { OccSubPanel, OccSubTabBar } from "@/components/occ-sub-tabs";
import { OwnerCustomBeatPrices } from "@/components/owner-custom-beat-prices";
import {
  OwnerMasterSale,
  type SaleCatalog,
} from "@/components/owner-master-sale";
import {
  canAccessPanel,
  DEFAULT_SUB,
  isOccPanelId as isTabId,
  isSubForTab,
  OCC_GROUPS as GROUPS,
  OCC_PANELS as PANELS,
  occSearchFromState,
  occStateFromLocation,
  panelGroup,
  type OccGroupId as GroupId,
  type OccPanelId as TabId,
  type OccSubId as SubId,
} from "@/lib/occ-command-nav";
import { OwnerMediaPreviews } from "@/components/owner-media-previews";
import { OwnerPodcastManager } from "@/components/owner-podcast-manager";
import { PodcastBookingDetails, PodcastBookingTag } from "@/components/admin/podcast-booking-details";
import type { PodcastBookingSummary } from "@/lib/podcast";
import { OwnerMerchManager } from "@/components/owner-merch-manager";
import { OwnerNewsletterBroadcast } from "@/components/owner-newsletter-broadcast";
import { TeamPermissionsPanel } from "@/components/team-permissions-panel";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import {
  canAccessOccTab,
  canEditOccTab,
  isOwnerAccount,
} from "@/lib/auth/permissions";
import { money } from "@/lib/format";
import type {
  FaqRow,
  PromoDiscountType,
  PromoRow,
  SaleCategoryId,
  ServicePackageRow,
  SiteSection,
  SiteSettings,
} from "@/lib/site-cms";
import {
  DEFAULT_SITE_SETTINGS,
  FAQ_CATEGORIES,
  SALE_CATEGORIES,
  faqCategoryLabel,
  mergeMasterSale,
  mergeSettings,
  type FaqCategoryId,
} from "@/lib/site-cms";

type PromoFormState = {
  code: string;
  label: string;
  mode: PromoDiscountType;
  percent_off: string;
  custom_price: string;
  applies_all: boolean;
  applies_to: SaleCategoryId[];
  expires_at: string;
  max_uses: string;
};

const EMPTY_PROMO_FORM: PromoFormState = {
  code: "",
  label: "",
  mode: "percent",
  percent_off: "20",
  custom_price: "0.00",
  applies_all: true,
  applies_to: [],
  expires_at: "",
  max_uses: "",
};

function toDatetimeLocalValue(iso: string | null | undefined) {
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

function promoFormFromRow(promo: PromoRow): PromoFormState {
  const applies = promo.applies_to?.length ? promo.applies_to : ["all"];
  const appliesAll = applies.includes("all");
  return {
    code: promo.code,
    label: promo.label || "",
    mode: promo.discount_type === "custom" ? "custom" : "percent",
    percent_off: promo.percent_off != null ? String(promo.percent_off) : "20",
    custom_price:
      promo.custom_price != null ? Number(promo.custom_price).toFixed(2) : "0.00",
    applies_all: appliesAll,
    applies_to: appliesAll
      ? []
      : (applies.filter((v): v is SaleCategoryId => v !== "all") as SaleCategoryId[]),
    expires_at: toDatetimeLocalValue(promo.expires_at),
    max_uses: promo.max_uses != null && promo.max_uses > 0 ? String(promo.max_uses) : "",
  };
}

function promoPayloadFromForm(form: PromoFormState) {
  return {
    code: form.code,
    label: form.label || form.code,
    discount_type: form.mode,
    mode: form.mode,
    percent_off: form.mode === "percent" ? Number(form.percent_off) || null : null,
    custom_price: form.mode === "custom" ? Number(form.custom_price) || 0 : null,
    applies_to: form.applies_all || form.applies_to.length === 0 ? ["all"] : form.applies_to,
    expires_at: fromDatetimeLocalValue(form.expires_at) || null,
    max_uses: form.max_uses.trim() === "" || Number(form.max_uses) <= 0 ? null : Number(form.max_uses),
  };
}

function promoStatusBits(promo: PromoRow) {
  const bits: string[] = [];
  if (promo.discount_type === "custom") {
    bits.push(
      promo.custom_price != null && promo.custom_price <= 0
        ? "Free"
        : `$${Number(promo.custom_price ?? 0).toFixed(2)}`,
    );
  } else if (promo.percent_off != null) {
    bits.push(`${promo.percent_off}%`);
  } else if (promo.amount_off != null) {
    bits.push(`$${promo.amount_off} off`);
  }
  const applies = promo.applies_to?.length ? promo.applies_to : ["all"];
  bits.push(applies.includes("all") ? "All products" : applies.join(", "));
  const max = promo.max_uses != null && promo.max_uses > 0 ? promo.max_uses : null;
  bits.push(max != null ? `${promo.uses_count ?? 0}/${max} uses` : `${promo.uses_count ?? 0} uses`);
  if (promo.expires_at) {
    const ts = Date.parse(promo.expires_at);
    if (Number.isFinite(ts)) {
      bits.push(ts <= Date.now() ? "Expired" : `Expires ${new Date(ts).toLocaleString()}`);
    }
  } else {
    bits.push("No expiry");
  }
  return bits;
}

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
  podcast?: PodcastBookingSummary | null;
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
  const { user } = useAuth();
  const access = useMemo(
    () => ({ email: user?.email, role: user?.role, permissions: user?.permissions }),
    [user?.email, user?.role, user?.permissions],
  );
  const owner = isOwnerAccount(access);
  const visibleTabs = useMemo(
    () => PANELS.filter((item) => canAccessPanel(access, item.id)),
    [access],
  );
  const visibleGroups = useMemo(
    () => GROUPS.filter((group) => visibleTabs.some((item) => item.group === group.id)),
    [visibleTabs],
  );

  const [tab, setTab] = useState<TabId>("newsletter");
  const [sub, setSub] = useState<SubId>(DEFAULT_SUB.newsletter);
  const [saleCat, setSaleCat] = useState<SaleCategoryId>("packages");
  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(() => new Set(["newsletter"]));
  const group = panelGroup(tab);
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
  const subByTabRef = useRef<Partial<Record<TabId, SubId>>>({});
  const panelByGroupRef = useRef<Partial<Record<GroupId, TabId>>>({});

  const [newPkg, setNewPkg] = useState({
    id: "",
    name: "",
    category: "mix",
    summary: "",
    price: "100",
    days: "2",
    daysMax: "",
    rush: "50",
    includes: "",
  });
  const [newFaq, setNewFaq] = useState<{ question: string; answer: string; category: FaqCategoryId }>({
    question: "",
    answer: "",
    category: "beats-licensing",
  });
  const [promoForm, setPromoForm] = useState<PromoFormState>(EMPTY_PROMO_FORM);
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);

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
    const needsCms = visibleTabs.some((item) => item.id !== "team" && item.id !== "merch");
    if (!needsCms) {
      setLoading(false);
      return;
    }
    void load();
  }, [load, visibleTabs]);

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, [tab]);

  useEffect(() => {
    if (loading || tab !== "pricing" || sub !== "master") return;
    if (typeof window === "undefined") return;
    if (window.location.hash.replace(/^#/, "") !== "master-sale") return;
    const node = document.getElementById("master-sale");
    if (node) node.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [loading, tab, sub]);

  const writeUrl = useCallback((nextTab: TabId, nextSub: SubId, nextCat: SaleCategoryId) => {
    try {
      const search = occSearchFromState(
        window.location.pathname,
        window.location.search,
        nextTab,
        nextSub,
        nextCat,
      );
      // Clear legacy hash once URL params own navigation
      const hash = window.location.hash.replace(/^#/, "") === "master-sale" ? "" : window.location.hash;
      window.history.replaceState(null, "", `${window.location.pathname}${search}${hash}`);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const apply = () => {
      const next = occStateFromLocation();
      setTab(next.tab);
      setSub(next.sub);
      setSaleCat(next.cat);
      subByTabRef.current[next.tab] = next.sub;
      panelByGroupRef.current[panelGroup(next.tab)] = next.tab;
      setVisitedTabs((prev) => {
        if (prev.has(next.tab)) return prev;
        const copy = new Set(prev);
        copy.add(next.tab);
        return copy;
      });
    };
    apply();
    window.addEventListener("hashchange", apply);
    window.addEventListener("popstate", apply);
    return () => {
      window.removeEventListener("hashchange", apply);
      window.removeEventListener("popstate", apply);
    };
  }, []);

  function selectTab(next: TabId) {
    if (!canAccessPanel(access, next)) return;
    subByTabRef.current[tab] = sub;
    panelByGroupRef.current[panelGroup(tab)] = tab;
    const remembered = subByTabRef.current[next];
    const resolved = isSubForTab(next, remembered) ? remembered : DEFAULT_SUB[next];
    setTab(next);
    setSub(resolved);
    panelByGroupRef.current[panelGroup(next)] = next;
    writeUrl(next, resolved, saleCat);
  }

  function selectGroup(next: GroupId) {
    const allowed = visibleTabs.filter((item) => item.group === next);
    if (!allowed.length) return;
    const remembered = panelByGroupRef.current[next];
    const pick = allowed.find((item) => item.id === remembered)?.id ?? allowed[0].id;
    selectTab(pick);
  }

  function selectSub(next: SubId) {
    if (!isSubForTab(tab, next)) return;
    setSub(next);
    subByTabRef.current[tab] = next;
    writeUrl(tab, next, saleCat);
  }

  function selectSaleCat(next: SaleCategoryId) {
    setSaleCat(next);
    writeUrl(tab, sub, next);
  }

  useEffect(() => {
    if (!visibleTabs.length) return;
    if (!visibleTabs.some((item) => item.id === tab)) {
      selectTab(visibleTabs[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-home when ACL or tab set changes
  }, [visibleTabs, tab]);

  const showTab = (id: TabId) =>
    !loading && visitedTabs.has(id) && canAccessPanel(access, id);

  const canEdit = (id: Exclude<TabId, "team" | "assistant" | "audit" | "merch">) =>
    canEditOccTab(access, id);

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
    if (!canEdit("pricing") && !canEdit("homepage") && !canEdit("legal")) {
      flash("error", "Missing edit permission.");
      return;
    }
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

  async function patchPackage(
    id: string,
    patch: Partial<ServicePackageRow>,
    options?: { quietOk?: boolean },
  ): Promise<boolean> {
    const previous = packages;
    setPackages((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    try {
      const body: Record<string, unknown> = { ...patch };
      if ("salePrice" in patch) {
        body.sale_price_override = patch.salePrice ?? null;
        delete body.salePrice;
      }
      const response = await fetch(`/api/owner/packages/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        package?: ServicePackageRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setPackages(previous);
        flash("error", data?.error ?? "Package update failed.");
        return false;
      }
      if (data.package) {
        setPackages((rows) => rows.map((row) => (row.id === id ? data.package! : row)));
      }
      if (!options?.quietOk) flash("ok", "Package updated.");
      return true;
    } catch {
      setPackages(previous);
      flash("error", "Package update failed.");
      return false;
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
        rush: "50",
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
    if (!canEdit("homepage")) {
      flash("error", "Missing edit permission.");
      return;
    }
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
      setNewFaq({ question: "", answer: "", category: "beats-licensing" });
      flash("ok", "FAQ added.");
    } catch {
      flash("error", "FAQ create failed.");
    } finally {
      setPending(false);
    }
  }

  async function loadRecommendedFaqs() {
    if (faqs.length > 0) {
      const ok = window.confirm(
        "Updates matching recommended questions in place and appends any missing ones. Custom FAQs that are not in the recommended set stay. Continue?",
      );
      if (!ok) return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/owner/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedRecommended: true }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        inserted?: FaqRow[];
        updated?: FaqRow[];
        count?: number;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        flash("error", data?.error ?? "Could not load recommended FAQs.");
        return;
      }
      const inserted = data.inserted ?? [];
      const updated = data.updated ?? [];
      if (updated.length || inserted.length) {
        setFaqs((rows) => {
          const byId = new Map(rows.map((row) => [row.id, row]));
          for (const row of updated) byId.set(row.id, row);
          for (const row of inserted) byId.set(row.id, row);
          return [...byId.values()].sort((a, b) => a.sort_order - b.sort_order);
        });
      }
      const parts = [
        updated.length ? `updated ${updated.length}` : null,
        inserted.length ? `added ${inserted.length}` : null,
      ].filter(Boolean);
      flash(
        "ok",
        parts.length
          ? `Recommended FAQs: ${parts.join(", ")}.`
          : "Recommended FAQs already match — nothing to change.",
      );
    } catch {
      flash("error", "Could not load recommended FAQs.");
    } finally {
      setPending(false);
    }
  }

  async function replaceWithRecommendedFaqs() {
    const ok = window.confirm(
      "Replace ALL FAQs with the recommended ones? This deletes every current FAQ (including custom questions) and cannot be undone from OCC.",
    );
    if (!ok) return;
    const okAgain = window.confirm("Confirm replace: wipe current FAQs and load the recommended set?");
    if (!okAgain) return;
    setPending(true);
    try {
      const response = await fetch("/api/owner/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replaceRecommended: true }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        faqs?: FaqRow[];
        inserted?: FaqRow[];
        deleted?: number;
        count?: number;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        flash("error", data?.error ?? "Could not replace FAQs.");
        return;
      }
      const next = data.faqs ?? data.inserted ?? [];
      setFaqs(next);
      flash(
        "ok",
        `Replaced FAQs: removed ${data.deleted ?? 0}, loaded ${data.count ?? next.length} recommended.`,
      );
    } catch {
      flash("error", "Could not replace FAQs.");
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

  function startEditPromo(promo: PromoRow) {
    setEditingPromoId(promo.id);
    setPromoForm(promoFormFromRow(promo));
  }

  function cancelEditPromo() {
    setEditingPromoId(null);
    setPromoForm(EMPTY_PROMO_FORM);
  }

  async function savePromo(event: FormEvent) {
    if (!canEdit("ops")) {
      flash("error", "Missing edit permission.");
      return;
    }
    event.preventDefault();
    setPending(true);
    try {
      const payload = promoPayloadFromForm(promoForm);
      const editing = Boolean(editingPromoId);
      const response = await fetch(
        editing ? `/api/owner/promos/${encodeURIComponent(editingPromoId!)}` : "/api/owner/promos",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        promo?: PromoRow;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.promo) {
        flash("error", data?.error ?? (editing ? "Promo update failed." : "Promo create failed."));
        return;
      }
      setPromos((rows) => {
        if (editing) {
          return rows.map((row) => (row.id === data.promo!.id ? data.promo! : row));
        }
        const withoutDup = rows.filter((row) => row.id !== data.promo!.id && row.code !== data.promo!.code);
        return [data.promo!, ...withoutDup];
      });
      setEditingPromoId(null);
      setPromoForm(EMPTY_PROMO_FORM);
      flash("ok", editing ? "Promo updated." : "Promo saved.");
    } catch {
      flash("error", editingPromoId ? "Promo update failed." : "Promo create failed.");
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
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      flash("error", response.status === 409 && data?.error ? data.error : "Booking update failed.");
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
    <section className="card-surface overflow-hidden rounded-2xl">
      <div className="border-b border-white/10 px-4 py-4 sm:px-5">
        <p className="text-[10px] font-bold tracking-[0.2em] text-[#E11D2E] uppercase">
          {owner ? "Owner Command Center" : "Command Center"}
        </p>
        <h2 className="mt-1 font-display text-2xl font-semibold text-[#F3F4F6]">
          {owner ? "Owner Command Center" : "Site Command Center"}
        </h2>
        <p className="mt-1 text-sm text-[#D1D5DB]">
          {owner
            ? "Live control for packages, beats, media, homepage, FAQ, promos, orders, legal, and team permissions."
            : "Sections granted by the owner. Unauthorized tabs stay hidden."}
        </p>
      </div>

      <div className="border-b border-white/10 px-3 py-2.5">
        <div
          role="tablist"
          aria-label="Command Center categories"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
        >
          {visibleGroups.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={group === item.id}
              onClick={() => selectGroup(item.id)}
              title={item.label}
              className={
                group === item.id
                  ? "rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-2 py-1.5 text-xs font-semibold text-white sm:px-3"
                  : "rounded-full border border-white/12 px-2 py-1.5 text-xs font-semibold text-[#D1D5DB] hover:border-[#E11D2E]/40 sm:px-3"
              }
            >
              <span className="sm:hidden">{item.shortLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>
        {visibleTabs.some((item) => item.group === group) ? (
          <div className="mt-2">
            <OccSubTabBar
              idPrefix="occ-panel"
              size="sm"
              aria-label={`${GROUPS.find((item) => item.id === group)?.label ?? "Command Center"} sections`}
              items={visibleTabs
                .filter((item) => item.group === group)
                .map((item) => ({
                  id: item.id,
                  label: item.label,
                  shortLabel: item.shortLabel,
                }))}
              value={tab}
              onChange={(id) => {
                if (isTabId(id)) selectTab(id);
              }}
            />
          </div>
        ) : null}
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {toast ? <Banner tone={toast.tone}>{toast.message}</Banner> : null}
        {loading && tab !== "team" && tab !== "merch" ? (
          <p className="text-sm text-[#D1D5DB]">Loading command center…</p>
        ) : null}
        {tab !== "team" &&
        tab !== "assistant" &&
        tab !== "audit" &&
        tab !== "merch" &&
        !canEdit(tab) &&
        canAccessOccTab(access, tab) ? (
          <Banner tone="ok">View only — edit actions are disabled for this section.</Banner>
        ) : null}

        {showTab("pricing") ? (
          <div hidden={tab !== "pricing"} className="space-y-4">
            <OccSubTabBar
              aria-label="Pricing sections"
              items={[
                { id: "master", label: "Master Sale", shortLabel: "Sale" },
                { id: "licenses", label: "License Defaults", shortLabel: "Licenses" },
                { id: "buyer", label: "Buyer Prices", shortLabel: "Buyer" },
                { id: "add", label: "Add Package", shortLabel: "Add" },
                {
                  id: "manage",
                  label: "Manage Packages",
                  shortLabel: "Manage",
                  badge: String(sortedPackages.length),
                },
                { id: "podcast", label: "Podcast Editing", shortLabel: "Podcast" },
              ]}
              value={sub}
              onChange={selectSub}
            />

            <OccSubPanel when="master" active={sub}>
              <OwnerMasterSale
                settings={{
                  ...settings,
                  master_sale: mergeMasterSale(settings.master_sale),
                }}
                saleCatalog={saleCatalog}
                pending={pending}
                category={saleCat}
                onCategoryChange={selectSaleCat}
                onChange={(next) => {
                  const normalized = mergeSettings(next);
                  setSettings(normalized);
                  settingsRef.current = normalized;
                }}
                onSave={(next) =>
                  void saveSettings(next, {
                    okMessage: "Master sale saved to site_settings.settings.master_sale.",
                  })
                }
              />
            </OccSubPanel>

            <OccSubPanel when="buyer" active={sub}>
              <OwnerCustomBeatPrices
                canEdit={canEdit("pricing")}
                beats={[
                  ...beats.map((beat) => ({ id: beat.id, title: beat.title })),
                  ...(saleCatalog?.beats ?? []).map((beat) => ({
                    id: beat.id,
                    title: beat.title,
                  })),
                ].filter((beat, index, all) => all.findIndex((b) => b.id === beat.id) === index)}
              />
            </OccSubPanel>

            <OccSubPanel when="licenses" active={sub}>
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
            </OccSubPanel>

            <OccSubPanel when="add" active={sub}>
              <form onSubmit={createPackage} className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Add package</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="ID">
                    <input
                      className={inputClass}
                      value={newPkg.id}
                      onChange={(e) => setNewPkg((p) => ({ ...p, id: e.target.value }))}
                      placeholder="remote-drop"
                      required
                    />
                  </Field>
                  <Field label="Name">
                    <input
                      className={inputClass}
                      value={newPkg.name}
                      onChange={(e) => setNewPkg((p) => ({ ...p, name: e.target.value }))}
                      required
                    />
                  </Field>
                  <Field label="Category">
                    <select
                      className={inputClass}
                      value={newPkg.category}
                      onChange={(e) => setNewPkg((p) => ({ ...p, category: e.target.value }))}
                    >
                      <option value="mix">mix</option>
                      <option value="video">video</option>
                      <option value="bundle">bundle</option>
                    </select>
                  </Field>
                  <Field label="Price">
                    <input
                      className={inputClass}
                      type="number"
                      value={newPkg.price}
                      onChange={(e) => setNewPkg((p) => ({ ...p, price: e.target.value }))}
                    />
                  </Field>
                  <Field label="Days">
                    <input
                      className={inputClass}
                      type="number"
                      value={newPkg.days}
                      onChange={(e) => setNewPkg((p) => ({ ...p, days: e.target.value }))}
                    />
                  </Field>
                  <Field label="Days max">
                    <input
                      className={inputClass}
                      type="number"
                      value={newPkg.daysMax}
                      onChange={(e) => setNewPkg((p) => ({ ...p, daysMax: e.target.value }))}
                    />
                  </Field>
                  <Field label="Rush fee">
                    <input
                      className={inputClass}
                      type="number"
                      value={newPkg.rush}
                      onChange={(e) => setNewPkg((p) => ({ ...p, rush: e.target.value }))}
                    />
                  </Field>
                </div>
                <Field label="Summary">
                  <input
                    className={inputClass}
                    value={newPkg.summary}
                    onChange={(e) => setNewPkg((p) => ({ ...p, summary: e.target.value }))}
                  />
                </Field>
                <Field label="Includes (one per line)">
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={newPkg.includes}
                    onChange={(e) => setNewPkg((p) => ({ ...p, includes: e.target.value }))}
                  />
                </Field>
                <button type="submit" className={primaryButton} disabled={pending}>
                  Create package
                </button>
              </form>
            </OccSubPanel>

            <OccSubPanel when="podcast" active={sub}>
              <OwnerPodcastManager
                canEdit={canEdit("pricing")}
                onFaqSaved={(faq) =>
                  setFaqs((rows) =>
                    rows.some((row) => row.id === faq.id)
                      ? rows.map((row) => (row.id === faq.id ? faq : row))
                      : [...rows, faq],
                  )
                }
              />
            </OccSubPanel>

            <OccSubPanel when="manage" active={sub}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 p-3 text-sm text-[#D1D5DB]">
                <span>Podcast Editing tiers, rush fees, and copy have their own editor.</span>
                <button type="button" className={ghostButton} onClick={() => selectSub("podcast")}>
                  Manage Podcast Editing
                </button>
              </div>
              <ul className="space-y-3">
                {sortedPackages.map((pkg, index) => (
                  <ManagePackageRow
                    key={pkg.id}
                    pkg={pkg}
                    index={index}
                    onReorder={reorderPackages}
                    onPatch={patchPackage}
                    onDelete={deletePackage}
                  />
                ))}
                {!sortedPackages.length ? (
                  <p className="text-sm text-[#D1D5DB]">No packages yet — add one in Add Package.</p>
                ) : null}
              </ul>
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("beats") ? (
          <div hidden={tab !== "beats"} className="space-y-4">
            <OccSubTabBar
              aria-label="Beats and vault sections"
              items={[
                { id: "uploads", label: "Upload Center", shortLabel: "Upload" },
                {
                  id: "catalog",
                  label: "Catalog Beats",
                  shortLabel: "Catalog",
                  badge: String(beats.length),
                },
              ]}
              value={sub}
              onChange={selectSub}
            />
            <OccSubPanel when="uploads" active={sub}>
              <UploadsPanel hideMediaPreviews />
            </OccSubPanel>
            <OccSubPanel when="catalog" active={sub}>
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
                  {!beats.length ? (
                    <p className="text-sm text-[#D1D5DB]">No beats in Supabase yet — upload in Upload Center.</p>
                  ) : null}
                </ul>
              </div>
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("media") ? (
          <div hidden={tab !== "media"}>
            <OwnerMediaPreviews compact sub={sub} onSubChange={selectSub} />
          </div>
        ) : null}

        {showTab("homepage") ? (
          <div hidden={tab !== "homepage"} className="space-y-4">
            <OccSubTabBar
              aria-label="Homepage sections"
              items={[
                { id: "copy", label: "Homepage Copy", shortLabel: "Copy" },
                {
                  id: "sections",
                  label: "Sections",
                  shortLabel: "Sections",
                  badge: String(sortedSections.length),
                },
              ]}
              value={sub}
              onChange={selectSub}
            />
            <OccSubPanel when="copy" active={sub} className="space-y-4">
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
              <button
                type="button"
                className={primaryButton}
                disabled={pending}
                onClick={() => void saveSettings(settings, { okMessage: "Homepage settings saved." })}
              >
                Save homepage copy
              </button>
            </OccSubPanel>
            <OccSubPanel when="sections" active={sub} className="space-y-3">
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  if (window.confirm("Reset section order & visibility to defaults?")) void saveSections([], true);
                }}
              >
                Reset sections to defaults
              </button>
              <ul className="space-y-2">
                {sortedSections.map((section, index) => (
                  <li
                    key={section.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2"
                  >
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
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("faq") ? (
          <div hidden={tab !== "faq"} className="space-y-4">
            <OccSubTabBar
              aria-label="FAQ sections"
              items={[
                { id: "add", label: "Add FAQ", shortLabel: "Add" },
                {
                  id: "manage",
                  label: "Manage FAQs",
                  shortLabel: "Manage",
                  badge: String(sortedFaqs.length),
                },
              ]}
              value={sub}
              onChange={selectSub}
            />
            <OccSubPanel when="add" active={sub}>
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="mr-auto text-sm text-[#D1D5DB]">
                  Load Recommended upserts the 12 by question (updates matches, appends missing, keeps custom). Replace
                  wipes the table and loads only the recommended set — use when the homepage still shows old FAQs.
                </p>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void loadRecommendedFaqs()}
                >
                  Load Recommended FAQs
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void replaceWithRecommendedFaqs()}
                >
                  Replace with Recommended
                </button>
              </div>
              <form onSubmit={createFaq} className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3">
                <Field label="Category">
                  <select
                    className={inputClass}
                    value={newFaq.category}
                    onChange={(e) =>
                      setNewFaq((f) => ({ ...f, category: e.target.value as FaqCategoryId }))
                    }
                  >
                    {FAQ_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Question">
                  <input
                    className={inputClass}
                    value={newFaq.question}
                    onChange={(e) => setNewFaq((f) => ({ ...f, question: e.target.value }))}
                    required
                  />
                </Field>
                <Field label="Answer">
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={newFaq.answer}
                    onChange={(e) => setNewFaq((f) => ({ ...f, answer: e.target.value }))}
                    required
                  />
                </Field>
                <button type="submit" className={primaryButton} disabled={pending}>
                  Add FAQ
                </button>
              </form>
            </OccSubPanel>
            <OccSubPanel when="manage" active={sub}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void loadRecommendedFaqs()}
                >
                  Load Recommended FAQs
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  disabled={pending}
                  onClick={() => void replaceWithRecommendedFaqs()}
                >
                  Replace with Recommended
                </button>
                <span className="text-xs text-[#9CA3AF]">
                  Load upserts by question; Replace deletes all then loads the recommended categorized FAQs.
                </span>
              </div>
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
                      <button
                        type="button"
                        className={ghostButton}
                        onClick={() => void patchFaq(faq.id, { is_active: !faq.is_active })}
                      >
                        {faq.is_active ? "Published" : "Hidden"}
                      </button>
                      <button type="button" className={ghostButton} onClick={() => void deleteFaq(faq.id)}>
                        Delete
                      </button>
                    </div>
                    <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                      {faqCategoryLabel(faq.category)}
                    </p>
                    <Field label="Category">
                      <select
                        className={inputClass}
                        value={faq.category}
                        onChange={(e) =>
                          void patchFaq(faq.id, { category: e.target.value as FaqCategoryId })
                        }
                      >
                        {FAQ_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <input
                      className={`${inputClass} mt-2`}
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
                {!sortedFaqs.length ? (
                  <p className="text-sm text-[#D1D5DB]">
                    No FAQs yet — add one, or click Load Recommended FAQs.
                  </p>
                ) : null}
              </ul>
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("ops") ? (
          <div hidden={tab !== "ops"} className="space-y-4">
            <OccSubTabBar
              aria-label="Promos and orders sections"
              items={[
                { id: "promos", label: "Promos", badge: String(promos.length) },
                { id: "bookings", label: "Bookings", badge: String(bookings.length) },
                { id: "orders", label: "Orders", badge: String(orders.length) },
                { id: "donations", label: "Donations", shortLabel: "Tips" },
              ]}
              value={sub}
              onChange={selectSub}
            />
            <OccSubPanel when="promos" active={sub} className="space-y-3">
              <p className="text-xs leading-5 text-[#9CA3AF]">
                All promo controls live here — create, edit, custom price, expiry, max uses, and product
                targets. No separate admin page.
              </p>
              <form
                onSubmit={savePromo}
                className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-[#F3F4F6]">
                    {editingPromoId ? `Edit promo · ${promoForm.code || "…"}` : "Create promo"}
                  </p>
                  {editingPromoId ? (
                    <button type="button" className={ghostButton} onClick={cancelEditPromo}>
                      Cancel edit
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Code">
                    <input
                      className={inputClass}
                      value={promoForm.code}
                      onChange={(e) => setPromoForm((p) => ({ ...p, code: e.target.value }))}
                      required
                      disabled={Boolean(editingPromoId)}
                    />
                  </Field>
                  <Field label="Label">
                    <input
                      className={inputClass}
                      value={promoForm.label}
                      onChange={(e) => setPromoForm((p) => ({ ...p, label: e.target.value }))}
                    />
                  </Field>
                  <Field label="Mode">
                    <div className="flex gap-2">
                      {(["percent", "custom"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={promoForm.mode === mode ? primaryButton : ghostButton}
                          onClick={() => setPromoForm((p) => ({ ...p, mode }))}
                        >
                          {mode === "percent" ? "% Off" : "Custom"}
                        </button>
                      ))}
                    </div>
                  </Field>
                  {promoForm.mode === "percent" ? (
                    <Field label="% off">
                      <input
                        className={inputClass}
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={promoForm.percent_off}
                        onChange={(e) => setPromoForm((p) => ({ ...p, percent_off: e.target.value }))}
                      />
                    </Field>
                  ) : (
                    <Field label="Custom price ($0.00 = Free)">
                      <input
                        className={inputClass}
                        type="number"
                        min={0}
                        step="0.01"
                        value={promoForm.custom_price}
                        onChange={(e) => setPromoForm((p) => ({ ...p, custom_price: e.target.value }))}
                      />
                    </Field>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Expires at (optional)">
                    <input
                      className={inputClass}
                      type="datetime-local"
                      value={promoForm.expires_at}
                      onChange={(e) => setPromoForm((p) => ({ ...p, expires_at: e.target.value }))}
                    />
                  </Field>
                  <Field label="Max uses (1 = single-use, blank = unlimited)">
                    <input
                      className={inputClass}
                      type="number"
                      min={0}
                      step={1}
                      placeholder="Unlimited"
                      value={promoForm.max_uses}
                      onChange={(e) => setPromoForm((p) => ({ ...p, max_uses: e.target.value }))}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Applies to">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={promoForm.applies_all ? primaryButton : ghostButton}
                          onClick={() =>
                            setPromoForm((p) => ({ ...p, applies_all: true, applies_to: [] }))
                          }
                        >
                          All
                        </button>
                        {SALE_CATEGORIES.map((cat) => {
                          const on = !promoForm.applies_all && promoForm.applies_to.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              className={on ? primaryButton : ghostButton}
                              onClick={() =>
                                setPromoForm((p) => {
                                  const next = new Set(p.applies_all ? [] : p.applies_to);
                                  if (next.has(cat.id)) next.delete(cat.id);
                                  else next.add(cat.id);
                                  const list = [...next] as SaleCategoryId[];
                                  return {
                                    ...p,
                                    applies_all: list.length === 0,
                                    applies_to: list,
                                  };
                                })
                              }
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                    </Field>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className={primaryButton} disabled={pending}>
                    {editingPromoId ? "Update" : "Save promo"}
                  </button>
                  {editingPromoId ? (
                    <p className="text-xs text-[#9CA3AF]">
                      Saves custom price, timer, usage limit, and product targets.
                    </p>
                  ) : null}
                </div>
              </form>
              <ul className="space-y-2">
                {promos.map((promo) => {
                  const bits = promoStatusBits(promo);
                  const expired =
                    Boolean(promo.expires_at) &&
                    Number.isFinite(Date.parse(promo.expires_at!)) &&
                    Date.parse(promo.expires_at!) <= Date.now();
                  const maxed =
                    promo.max_uses != null &&
                    promo.max_uses > 0 &&
                    (promo.uses_count ?? 0) >= promo.max_uses;
                  return (
                    <li
                      key={promo.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-[#F3F4F6]">
                          <span className="font-semibold">{promo.code}</span> — {promo.label || "Promo"}
                        </p>
                        <p className="mt-0.5 text-xs text-[#9CA3AF]">{bits.join(" · ")}</p>
                        {expired || maxed ? (
                          <p className="mt-0.5 text-xs text-[#E11D2E]">
                            {expired ? "Expired" : "Max uses reached"}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={ghostButton}
                          onClick={() => startEditPromo(promo)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={ghostButton}
                          onClick={() => void togglePromo(promo.id, !promo.is_active)}
                        >
                          {promo.is_active ? "Active" : "Off"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </OccSubPanel>
            <OccSubPanel when="bookings" active={sub}>
              <ul className="space-y-2">
                {bookings.map((booking) => (
                  <li
                    key={booking.id}
                    className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-[#D1D5DB]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {booking.podcast ? <PodcastBookingTag /> : null}
                        <p className="font-medium text-[#F3F4F6]">
                          {booking.client_name ?? "Client"} · {booking.package_name ?? "Package"}
                        </p>
                        <p className="text-xs">
                          {booking.email} · DOB owner-only (masked) · attests{" "}
                          {booking.attestation_hash ? `${String(booking.attestation_hash).slice(0, 8)}…` : "—"}
                        </p>
                        <p className="text-xs">
                          Due {booking.due_today_cents != null ? money(booking.due_today_cents / 100) : "—"} ·{" "}
                          {booking.payment ?? "—"} ·{" "}
                          {booking.created_at ? new Date(booking.created_at).toLocaleString() : ""}
                        </p>
                      </div>
                      <select
                        className={inputClass}
                        value={booking.status ?? "pending"}
                        onChange={(e) => void patchBooking(booking.id, e.target.value)}
                      >
                        {[
                          ...(booking.status &&
                          !["pending", "confirmed", "in_progress", "delivered", "cancelled"].includes(booking.status)
                            ? [booking.status]
                            : []),
                          "pending",
                          "confirmed",
                          "in_progress",
                          "delivered",
                          "cancelled",
                        ].map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>
                    {booking.podcast ? (
                      <>
                        <p className="mt-1 text-xs">
                          {booking.project_title}
                          {booking.quoted_price_cents != null ? ` · Total ${money(booking.quoted_price_cents / 100)}` : ""}
                        </p>
                        <PodcastBookingDetails
                          summary={booking.podcast}
                          clientName={booking.client_name}
                          clientEmail={booking.email}
                        />
                      </>
                    ) : null}
                  </li>
                ))}
                {!bookings.length ? <p className="text-sm text-[#D1D5DB]">No bookings yet.</p> : null}
              </ul>
            </OccSubPanel>
            <OccSubPanel when="orders" active={sub} className="space-y-3">
              <ul className="space-y-2">
                {orders.map((order) => (
                  <li
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm"
                  >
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
              <p className="text-xs text-[#D1D5DB]">
                License / split-sheet links and Resend delivery status appear on fulfilled orders in{" "}
                <Link href="/admin" className="text-[#C81D48] hover:underline">
                  /admin
                </Link>{" "}
                when Stripe + Resend are live.
              </p>
            </OccSubPanel>
            <OccSubPanel when="donations" active={sub}>
              <OwnerDonations settings={settings} onSettingsChange={setSettings} />
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("newsletter") ? (
          <div hidden={tab !== "newsletter"}>
            <OwnerNewsletterBroadcast sub={sub} onSubChange={selectSub} />
          </div>
        ) : null}

        {showTab("legal") ? (
          <div hidden={tab !== "legal"} className="space-y-4">
            <OccSubTabBar
              aria-label="Legal and email sections"
              items={[
                { id: "legal", label: "Legal Entity", shortLabel: "Legal" },
                { id: "email", label: "Email & Consent", shortLabel: "Email" },
              ]}
              value={sub}
              onChange={selectSub}
            />
            <OccSubPanel when="legal" active={sub} className="space-y-3">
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
                  onClick={() => void saveSettings(settings, { okMessage: "Legal settings saved." })}
                >
                  Save legal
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
            </OccSubPanel>
            <OccSubPanel when="email" active={sub} className="space-y-3">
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
              <button
                type="button"
                className={primaryButton}
                disabled={pending}
                onClick={() => void saveSettings(settings, { okMessage: "Email settings saved." })}
              >
                Save email
              </button>
            </OccSubPanel>
          </div>
        ) : null}

        {showTab("team") || tab === "team" ? (
          <div hidden={tab !== "team"}>
            <TeamPermissionsPanel />
          </div>
        ) : null}

        {showTab("assistant") ? (
          <div hidden={tab !== "assistant"}>
            <OwnerAssistant />
          </div>
        ) : null}

        {showTab("audit") ? (
          <div hidden={tab !== "audit"}>
            <OwnerAuditLogs />
          </div>
        ) : null}

        {tab === "merch" && canAccessPanel(access, "merch") ? (
          <div>
            <OwnerMerchManager />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function ManagePackageRow({
  pkg,
  index,
  onReorder,
  onPatch,
  onDelete,
}: {
  pkg: ServicePackageRow;
  index: number;
  onReorder: (index: number, direction: -1 | 1) => void | Promise<void>;
  onPatch: (
    id: string,
    patch: Partial<ServicePackageRow>,
    options?: { quietOk?: boolean },
  ) => Promise<boolean>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [saleDraft, setSaleDraft] = useState(
    pkg.salePrice == null ? "" : String(pkg.salePrice),
  );
  const [savingSale, setSavingSale] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const savedTimer = useRef<number | null>(null);

  useEffect(() => {
    setSaleDraft(pkg.salePrice == null ? "" : String(pkg.salePrice));
  }, [pkg.id, pkg.salePrice]);

  useEffect(() => {
    return () => {
      if (savedTimer.current != null) window.clearTimeout(savedTimer.current);
    };
  }, []);

  async function saveSaleOverride() {
    const trimmed = saleDraft.trim();
    let next: number | null = null;
    if (trimmed !== "") {
      const n = Number(trimmed);
      if (!Number.isFinite(n) || n < 0) return;
      next = Math.round(n * 100) / 100;
    }
    const current = pkg.salePrice == null ? null : Number(pkg.salePrice);
    if (next === current || (next == null && current == null)) {
      setSavedFlash(true);
      if (savedTimer.current != null) window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSavedFlash(false), 1600);
      return;
    }
    setSavingSale(true);
    const ok = await onPatch(pkg.id, { salePrice: next }, { quietOk: true });
    setSavingSale(false);
    if (!ok) return;
    setSavedFlash(true);
    if (savedTimer.current != null) window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSavedFlash(false), 1600);
  }

  return (
    <li className="rounded-xl border border-white/10 bg-black/25 p-3">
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
            {pkg.salePrice != null ? (
              <span className="text-[#E11D2E]">
                {" "}
                · sale {pkg.salePrice === 0 ? "Free" : money(pkg.salePrice)}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={ghostButton} onClick={() => void onReorder(index, -1)}>
            Up
          </button>
          <button type="button" className={ghostButton} onClick={() => void onReorder(index, 1)}>
            Down
          </button>
          <button
            type="button"
            className={ghostButton}
            onClick={() => void onPatch(pkg.id, { is_popular: !pkg.is_popular })}
          >
            {pkg.is_popular ? "Unpopular" : "POPULAR"}
          </button>
          <button
            type="button"
            className={ghostButton}
            onClick={() => void onPatch(pkg.id, { is_active: !pkg.is_active })}
          >
            {pkg.is_active ? "Active" : "Off"}
          </button>
          <button type="button" className={ghostButton} onClick={() => void onDelete(pkg.id)}>
            Delete
          </button>
        </div>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input
          className={inputClass}
          defaultValue={pkg.name}
          aria-label={`${pkg.name} name`}
          onBlur={(e) => {
            if (e.target.value !== pkg.name) void onPatch(pkg.id, { name: e.target.value });
          }}
        />
        <input
          className={inputClass}
          type="number"
          defaultValue={pkg.price}
          aria-label={`${pkg.name} price`}
          onBlur={(e) => void onPatch(pkg.id, { price: Number(e.target.value) })}
        />
        <input
          className={inputClass}
          type="number"
          defaultValue={pkg.rush}
          aria-label={`${pkg.name} rush`}
          onBlur={(e) => void onPatch(pkg.id, { rush: Number(e.target.value) })}
        />
        <input
          className={inputClass}
          defaultValue={pkg.summary}
          aria-label={`${pkg.name} summary`}
          onBlur={(e) => {
            if (e.target.value !== pkg.summary) void onPatch(pkg.id, { summary: e.target.value });
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
        <Field label="Sale Price Override ($0 = Free)">
          <input
            className={inputClass}
            type="number"
            min={0}
            step="0.01"
            placeholder="blank = none"
            value={saleDraft}
            onChange={(e) => setSaleDraft(e.target.value)}
            aria-label={`${pkg.name} sale price override`}
          />
        </Field>
        <button
          type="button"
          className={primaryButton}
          disabled={savingSale}
          onClick={() => void saveSaleOverride()}
        >
          {savingSale ? "Saving…" : "Save"}
        </button>
        {savedFlash ? (
          <span className="pb-2 text-sm font-semibold text-[#E11D2E]" role="status">
            Saved!
          </span>
        ) : null}
      </div>
    </li>
  );
}

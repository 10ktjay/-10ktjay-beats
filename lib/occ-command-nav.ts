import { canAccessOccTab, isAdminOrOwner, type AccessInput, type OccTabId } from "@/lib/auth/permissions";
import { SALE_CATEGORIES, type SaleCategoryId } from "@/lib/site-cms";

export type OccPanelId = OccTabId | "merch";

export type OccSubId = string;

export type OccGroupId = "sales" | "site" | "broadcast" | "admin";

export const DEFAULT_SUB: Record<OccPanelId, OccSubId> = {
  pricing: "master",
  beats: "uploads",
  merch: "items",
  media: "ab",
  homepage: "copy",
  faq: "add",
  ops: "promos",
  legal: "legal",
  newsletter: "compose",
  team: "members",
  assistant: "chat",
  audit: "log",
};

export const SUB_BY_TAB: Record<OccPanelId, readonly OccSubId[]> = {
  pricing: ["master", "licenses", "buyer", "add", "manage", "podcast"],
  beats: ["uploads", "catalog"],
  merch: ["items"],
  media: ["ab", "video", "library"],
  homepage: ["copy", "sections"],
  faq: ["add", "manage"],
  ops: ["promos", "bookings", "orders", "donations"],
  legal: ["legal", "email"],
  newsletter: ["compose", "subscribers"],
  team: ["members"],
  assistant: ["chat"],
  audit: ["log"],
};

export const OCC_GROUPS: Array<{ id: OccGroupId; label: string; shortLabel: string }> = [
  { id: "sales", label: "Store & Sales", shortLabel: "Sales" },
  { id: "site", label: "Site & Content", shortLabel: "Site" },
  { id: "broadcast", label: "Broadcast", shortLabel: "Broadcast" },
  { id: "admin", label: "Admin", shortLabel: "Admin" },
];

export const OCC_PANELS: Array<{
  id: OccPanelId;
  group: OccGroupId;
  label: string;
  shortLabel?: string;
}> = [
  { id: "pricing", group: "sales", label: "Pricing & Packages", shortLabel: "Pricing" },
  { id: "beats", group: "sales", label: "Beats & Vault", shortLabel: "Beats" },
  { id: "merch", group: "sales", label: "Merch", shortLabel: "Merch" },
  { id: "ops", group: "sales", label: "Promos & Orders", shortLabel: "Orders" },
  { id: "homepage", group: "site", label: "Homepage & Sections", shortLabel: "Homepage" },
  { id: "media", group: "site", label: "Media Previews", shortLabel: "Media" },
  { id: "faq", group: "site", label: "FAQ Manager", shortLabel: "FAQ" },
  { id: "newsletter", group: "broadcast", label: "Newsletter Broadcast", shortLabel: "Newsletter" },
  { id: "legal", group: "broadcast", label: "Legal & Email", shortLabel: "Legal" },
  { id: "team", group: "admin", label: "Team & Permissions", shortLabel: "Team" },
  { id: "assistant", group: "admin", label: "AI Assistant", shortLabel: "Assistant" },
  { id: "audit", group: "admin", label: "Audit Logs", shortLabel: "Audit" },
];

const GROUP_IDS = new Set<OccGroupId>(OCC_GROUPS.map((item) => item.id));
const PANEL_IDS = new Set<OccPanelId>(OCC_PANELS.map((item) => item.id));
const SALE_CATEGORY_IDS = new Set<SaleCategoryId>(SALE_CATEGORIES.map((item) => item.id));

export const GROUP_DEFAULT_PANEL: Record<OccGroupId, OccPanelId> = {
  sales: "pricing",
  site: "homepage",
  broadcast: "newsletter",
  admin: "team",
};

export function isOccGroupId(value: string | null | undefined): value is OccGroupId {
  return Boolean(value && GROUP_IDS.has(value as OccGroupId));
}

export function isOccPanelId(value: string | null | undefined): value is OccPanelId {
  return Boolean(value && PANEL_IDS.has(value as OccPanelId));
}

export function isSubForTab(tab: OccPanelId, value: string | null | undefined): value is OccSubId {
  return Boolean(value && SUB_BY_TAB[tab].includes(value));
}

export function panelGroup(tab: OccPanelId): OccGroupId {
  return OCC_PANELS.find((item) => item.id === tab)?.group ?? "broadcast";
}

export function canAccessPanel(access: AccessInput, tab: OccPanelId) {
  if (tab === "merch") return isAdminOrOwner({ role: access.role });
  return canAccessOccTab(access, tab);
}

function isSaleCategoryId(value: string | null | undefined): value is SaleCategoryId {
  return Boolean(value && SALE_CATEGORY_IDS.has(value as SaleCategoryId));
}

function resolveInner(tab: OccPanelId, value: string | null | undefined): OccSubId {
  return isSubForTab(tab, value) ? value : DEFAULT_SUB[tab];
}

/** Unique inner-sub match inside a category, e.g. site + copy → homepage. */
function panelForInner(group: OccGroupId | null, inner: string | null | undefined): OccPanelId | null {
  if (!inner) return null;
  const matches = OCC_PANELS.filter(
    (item) => (!group || item.group === group) && SUB_BY_TAB[item.id].includes(inner),
  );
  return matches.length === 1 ? matches[0].id : null;
}

export type OccLocationState = { tab: OccPanelId; sub: OccSubId; cat: SaleCategoryId };

/** On /admin, OCC uses ?occ= to avoid clashing with AdminShell ?tab=. Elsewhere ?tab=. */
export function occTabParamKey(pathname = typeof window !== "undefined" ? window.location.pathname : "") {
  return pathname.startsWith("/admin") ? "occ" : "tab";
}

/**
 * New: ?tab=sales&sub=merch and ?tab=site&sub=homepage&pane=copy
 * Legacy: ?tab=homepage&sub=copy, ?tab=pricing&sub=manage, #master-sale
 * On /admin the category/panel lives on ?occ= so AdminShell can keep ?tab=.
 */
export function occStateFromLocation(
  location: { pathname: string; search: string; hash: string } = typeof window !== "undefined"
    ? window.location
    : { pathname: "/account", search: "", hash: "" },
): OccLocationState {
  const fallback: OccLocationState = {
    tab: "newsletter",
    sub: DEFAULT_SUB.newsletter,
    cat: "packages",
  };
  try {
    const params = new URLSearchParams(location.search);
    const rawHash = location.hash.replace(/^#/, "").trim();
    const tabKey = occTabParamKey(location.pathname);

    // Legacy deep-link: #master-sale → Pricing → Master Sale
    if (rawHash === "master-sale") {
      return { tab: "pricing", sub: "master", cat: "packages" };
    }

    const fromQuery = params.get(tabKey) || params.get(tabKey === "occ" ? "tab" : "occ");
    const subRaw = params.get("sub");
    const paneRaw = params.get("pane") || params.get("inner");
    const catRaw = params.get("cat");
    const cat = isSaleCategoryId(catRaw) ? catRaw : "packages";

    const fromHash = (() => {
      if (!rawHash) return null;
      const hashParams = new URLSearchParams(rawHash.includes("=") ? rawHash : `tab=${rawHash}`);
      return hashParams.get("tab") || hashParams.get("occ") || rawHash;
    })();
    const token = fromQuery || fromHash;

    if (isOccPanelId(token)) {
      return { tab: token, sub: resolveInner(token, paneRaw || subRaw), cat };
    }

    if (isOccGroupId(token)) {
      if (isOccPanelId(subRaw) && panelGroup(subRaw) === token) {
        return { tab: subRaw, sub: resolveInner(subRaw, paneRaw), cat };
      }
      const inferred = panelForInner(token, subRaw);
      if (inferred) {
        return { tab: inferred, sub: resolveInner(inferred, subRaw), cat };
      }
      const panel = GROUP_DEFAULT_PANEL[token];
      return { tab: panel, sub: resolveInner(panel, paneRaw), cat };
    }

    return { ...fallback, cat };
  } catch {
    return fallback;
  }
}

export function occSearchFromState(
  pathname: string,
  currentSearch: string,
  nextTab: OccPanelId,
  nextSub: OccSubId,
  nextCat: SaleCategoryId,
) {
  const params = new URLSearchParams(currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch);
  const tabKey = occTabParamKey(pathname);
  params.set(tabKey, panelGroup(nextTab));
  if (tabKey === "occ" && !params.get("tab")) params.set("tab", "owner");
  params.set("sub", nextTab);
  params.delete("inner");
  if (nextTab !== "merch" && SUB_BY_TAB[nextTab].length > 1) {
    params.set("pane", nextSub);
  } else {
    params.delete("pane");
  }
  if (nextTab === "pricing" && nextSub === "master") {
    params.set("cat", nextCat);
  } else {
    params.delete("cat");
  }
  const search = params.toString();
  return search ? `?${search}` : "";
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import type { PermissionKey } from "@/lib/auth/permissions";
import { cx } from "@/lib/format";
import type { PromoRow } from "@/lib/site-cms";
import { studioFetch } from "@/lib/studio/client";
import { AddonsTab } from "@/components/admin/studio/addons-tab";
import { AgreementTab } from "@/components/admin/studio/agreement-tab";
import { CalendarTab } from "@/components/admin/studio/calendar-tab";
import { ClientsTab } from "@/components/admin/studio/clients-tab";
import { ContentTab } from "@/components/admin/studio/content-tab";
import { CustomInvoicesTab } from "@/components/admin/studio/custom-invoices-tab";
import { PromosTab } from "@/components/admin/studio/promos-tab";
import { ServicesTab } from "@/components/admin/studio/services-tab";
import { SettingsTab } from "@/components/admin/studio/settings-tab";
import {
  changedKeys,
  Loading,
  muted,
  useResource,
  type ConfigKey,
  type ConfigPatch,
  type StudioAdminConfig,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

const CONFIG_URL = "/api/admin/studio/config";

type Access = Pick<StudioTabProps, "config" | "canEdit" | "has">;
const anyKey = (a: Access, keys: ConfigKey[]) => keys.some(a.canEdit);

const SUB_TABS: Array<{ id: string; label: string; allowed: (a: Access) => boolean }> = [
  { id: "calendar", label: "Calendar", allowed: (a) => a.has("promos_orders") },
  { id: "invoices", label: "Custom Invoices", allowed: (a) => a.has("promos_orders") },
  { id: "services", label: "Services", allowed: (a) => a.has("pricing_view") || a.has("pricing_edit") },
  { id: "addons", label: "Add-ons", allowed: (a) => a.canEdit("addons") || (a.has("pricing_view") && Boolean(a.config.addons)) },
  { id: "promos", label: "Promos", allowed: (a) => a.has("promos_orders") || anyKey(a, ["announcement", "heroCallout", "allowAllCategoryPromos"]) },
  { id: "content", label: "Content", allowed: (a) => a.has("faq") || anyKey(a, ["intros", "checklists", "podcastSamples", "contactEmail", "supportEmail", "socials"]) },
  { id: "agreement", label: "Agreement", allowed: (a) => a.has("legal_email") },
  { id: "settings", label: "Settings", allowed: (a) => anyKey(a, ["policy", "ownerNotifyEmail"]) },
  { id: "clients", label: "Clients", allowed: (a) => a.has("promos_orders") || a.has("moderation_users") },
];

const readSub = () => (typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("sub") ?? ""));

export function StudioAdminPanel({ onNavigate }: { onNavigate?: (href: string) => void }) {
  const { data, error, now, reload, setData } = useResource<StudioAdminConfig>(CONFIG_URL);
  // Nothing tab-specific renders before the config loads, so reading the URL here is hydration-safe.
  const [sub, setSub] = useState(readSub);

  useEffect(() => {
    const sync = () => setSub(readSub());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const config = data?.config;
  const saveConfig = useCallback(
    async (patch: ConfigPatch) => {
      const saved = config ?? {};
      const changed = changedKeys(saved, patch);
      if (!Object.keys(changed).length) return saved;
      const result = await studioFetch<{ config: ConfigPatch }>(CONFIG_URL, { method: "PATCH", body: { config: changed } });
      setData((d) => ({ ...d, config: result.config }));
      return result.config;
    },
    [config, setData],
  );

  if (!data) return <Loading error={error} label="Studio Booking" onRetry={() => void reload()} />;

  const access: Access = {
    config: data.config,
    canEdit: (key) => data.editable.includes(key),
    has: (perm: PermissionKey) => data.perms.includes(perm),
  };
  const tabs = SUB_TABS.filter((t) => t.allowed(access));
  const active = (tabs.find((t) => t.id === sub) ?? tabs[0])?.id;
  if (!active) return <p className={muted}>No Studio Booking sections are available for this account.</p>;

  const props: StudioTabProps = { ...access, saveConfig, navigate: onNavigate ?? ((href) => window.location.assign(href)) };
  const setPromos = (update: (rows: PromoRow[]) => PromoRow[]) => setData((d) => ({ ...d, promos: update(d.promos) }));

  function select(id: string) {
    setSub(id);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", "studio");
    params.set("sub", id);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  }

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h2 className="font-display text-xl font-semibold text-white">Studio Booking</h2>
        <p className="mt-1 text-sm text-[#A1A1AA]">Sessions, services, pricing, and the booking experience.</p>
      </div>
      <nav aria-label="Studio Booking sections" className={cx(ADMIN_GLASS, "grid grid-cols-2 gap-1 p-1 min-[480px]:grid-cols-4 lg:flex")}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={active === t.id ? "page" : undefined}
            onClick={() => select(t.id)}
            className={cx(
              "min-h-10 min-w-0 rounded-xl px-2 py-2 text-sm font-semibold transition lg:flex-1",
              active === t.id ? "bg-white/[0.08] text-white" : "text-[#A1A1AA] hover:text-white",
            )}
            style={active === t.id ? { boxShadow: `inset 0 -2px 0 ${ADMIN_ACCENT}` } : undefined}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {active === "calendar" ? <CalendarTab {...props} /> : null}
      {active === "invoices" ? <CustomInvoicesTab {...props} /> : null}
      {active === "services" ? <ServicesTab {...props} /> : null}
      {active === "addons" ? <AddonsTab {...props} /> : null}
      {active === "promos" ? <PromosTab {...props} promos={data.promos} setPromos={setPromos} now={now} /> : null}
      {active === "content" ? <ContentTab {...props} /> : null}
      {active === "agreement" ? <AgreementTab /> : null}
      {active === "settings" ? <SettingsTab {...props} /> : null}
      {active === "clients" ? <ClientsTab {...props} /> : null}
    </div>
  );
}

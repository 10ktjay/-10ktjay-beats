"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  canAccessAdminTab,
  canAccessOccTab,
  hasAnyAdminAccess,
  hasAnyOccAccess,
  hasPermission,
  isOwnerAccount,
} from "@/lib/auth/permissions";
import { ADMIN_ACCENT, ADMIN_GLASS, ADMIN_TABS, type AdminTabId } from "@/lib/admin-ui";
import { cx } from "@/lib/format";
import { STUDIO_ADMIN_PERMISSIONS } from "@/lib/studio/admin-access";
import { useAuth } from "@/components/auth-provider";
import { SignInGate } from "@/components/sign-in-gate";
import { OverviewPanel } from "@/components/admin/overview-panel";
import { OrdersBookingsPanel } from "@/components/admin/orders-bookings-panel";
import { StudioAdminPanel } from "@/components/admin/studio/studio-admin-panel";
import { UsersPanel } from "@/components/admin/users-panel";
import { UploadsPanel } from "@/components/admin/uploads-panel";
import { BookPricesPanel } from "@/components/admin/book-prices-panel";
import { SubmissionsDesk } from "@/components/admin/submissions-desk";
import { OwnerCommandCenter } from "@/components/owner-command-center";
import { TeamPermissionsPanel } from "@/components/team-permissions-panel";
import { inputClass } from "@/components/ui";

function readTabFromUrl(): AdminTabId {
  if (typeof window === "undefined") return "overview";
  const params = new URLSearchParams(window.location.search);
  const value = params.get("tab");
  if (ADMIN_TABS.some((item) => item.id === value)) return value as AdminTabId;
  if (params.get("booking")) return "orders";
  return params.get("occ") ? "owner" : "overview";
}

/** Studio Booking and the Command Center both use ?sub=, so drop it when crossing between them. */
function clearScopedParams(from: AdminTabId, to: AdminTabId) {
  if (from === to) return;
  const key = from === "studio" ? "sub" : from === "orders" ? "booking" : "";
  const params = new URLSearchParams(window.location.search);
  if (!key || !params.has(key)) return;
  params.delete(key);
  window.history.replaceState(null, "", `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`);
}

const PODCAST_ADMIN_HREF = "/admin?tab=owner&occ=sales&sub=pricing&pane=podcast";

export function AdminShell({ initialTab }: { initialTab?: AdminTabId }) {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<AdminTabId>(initialTab ?? "overview");

  useEffect(() => {
    if (!initialTab) setTab(readTabFromUrl());
  }, [initialTab]);

  const tabRead = useRef(Boolean(initialTab));

  useEffect(() => {
    // Keep ?tab= intact until the value read from the URL has been applied.
    if (!tabRead.current) {
      if (readTabFromUrl() !== tab) return;
      tabRead.current = true;
    }
    const params = new URLSearchParams(window.location.search);
    if (tab === "overview") params.delete("tab");
    else params.set("tab", tab);
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState(null, "", next);
  }, [tab]);

  function selectTab(next: AdminTabId) {
    clearScopedParams(tab, next);
    setTab(next);
  }

  function openAdminHref(href: string) {
    window.history.replaceState(null, "", href);
    window.dispatchEvent(new PopStateEvent("popstate"));
    setTab(readTabFromUrl());
  }

  function openPodcastEditor() {
    openAdminHref(PODCAST_ADMIN_HREF);
  }

  const access = useMemo(
    () => ({ email: user?.email, role: user?.role, permissions: user?.permissions }),
    [user?.email, user?.role, user?.permissions],
  );

  const owner = isOwnerAccount(access);
  const occAccess = hasAnyOccAccess(access);
  const studioAccess = STUDIO_ADMIN_PERMISSIONS.some((perm) => hasPermission(access, perm));

  const tabs = useMemo(() => {
    return ADMIN_TABS.filter((item) => {
      switch (item.id) {
        case "overview":
          return hasAnyAdminAccess(access);
        case "moderation":
          return canAccessAdminTab(access, "submissions") || canAccessAdminTab(access, "live");
        case "orders":
          return canAccessAdminTab(access, "bookings");
        case "studio":
          return studioAccess;
        case "users":
          return canAccessAdminTab(access, "users");
        case "catalog":
          return canAccessAdminTab(access, "uploads");
        case "owner":
          return occAccess;
        case "team":
          return owner;
        default:
          return false;
      }
    });
  }, [access, owner, occAccess, studioAccess]);

  useEffect(() => {
    if (tabs.length && !tabs.some((item) => item.id === tab)) {
      setTab(tabs[0].id);
    }
  }, [tabs, tab]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-[#A1A1AA]">Checking admin access…</div>
    );
  }

  return (
    <SignInGate title="Sign in to access admin tools" description="Master Owner and granted team members only.">
      {!user || !hasAnyAdminAccess(access) ? (
        <section className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-semibold text-white">Admin access required</h1>
          <p className="mt-3 text-sm text-[#A1A1AA]">
            Your account does not have admin permissions. Contact the Master Owner.
          </p>
        </section>
      ) : (
        <div className="mx-auto max-w-7xl overflow-x-clip px-4 py-8">
          <header className={`${ADMIN_GLASS} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p
                  className="text-xs font-semibold tracking-[0.16em] uppercase"
                  style={{ color: ADMIN_ACCENT }}
                >
                  Control center
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold text-white">Admin</h1>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  Moderation, orders, users, and catalog — thumb-friendly on mobile.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {occAccess ? (
                  <>
                    <button
                      type="button"
                      onClick={() => selectTab("owner")}
                      className="inline-flex rounded-full px-4 py-2.5 text-sm font-semibold text-white"
                      style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }}
                    >
                      {owner ? "Owner Command Center" : "Command Center"}
                    </button>
                    <Link
                      href="/account?tab=pricing&sub=manage"
                      className="inline-flex rounded-full border border-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.06]"
                    >
                      OCC on Account
                    </Link>
                  </>
                ) : null}
                {canAccessOccTab(access, "pricing") ? (
                  <button
                    type="button"
                    onClick={openPodcastEditor}
                    className="inline-flex rounded-full border border-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.06]"
                  >
                    Podcast Editing
                  </button>
                ) : null}
                {canAccessAdminTab(access, "live") ? (
                  <Link
                    href="/admin/live-react"
                    className="inline-flex rounded-full px-4 py-2.5 text-sm font-semibold text-white"
                    style={{
                      backgroundImage: owner
                        ? undefined
                        : `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})`,
                      ...(owner
                        ? { border: "1px solid rgba(255,255,255,0.15)" }
                        : null),
                    }}
                  >
                    Open Live Stage
                  </Link>
                ) : null}
              </div>
            </div>
          </header>

          {/* Mobile section selector */}
          <div className="mt-4 md:hidden">
            <label className="sr-only" htmlFor="admin-tab">
              Admin section
            </label>
            <select
              id="admin-tab"
              className={inputClass}
              value={tab}
              onChange={(event) => selectTab(event.target.value as AdminTabId)}
            >
              {tabs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Desktop tabs */}
          <div className={`${ADMIN_GLASS} mt-4 hidden gap-1 p-1 md:flex`}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={cx(
                  "flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  tab === item.id ? "bg-white/[0.08] text-white" : "text-[#A1A1AA] hover:text-white",
                )}
                style={tab === item.id ? { boxShadow: `inset 0 -2px 0 ${ADMIN_ACCENT}` } : undefined}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {tab === "overview" ? <OverviewPanel onJump={(next) => setTab(next as AdminTabId)} /> : null}
            {tab === "moderation" &&
            (canAccessAdminTab(access, "submissions") || canAccessAdminTab(access, "live")) ? (
              <SubmissionsDesk embedded />
            ) : null}
            {tab === "orders" && canAccessAdminTab(access, "bookings") ? (
              <OrdersBookingsPanel onNavigate={openAdminHref} />
            ) : null}
            {tab === "studio" && studioAccess ? <StudioAdminPanel onNavigate={openAdminHref} /> : null}
            {tab === "users" && canAccessAdminTab(access, "users") ? <UsersPanel /> : null}
            {tab === "catalog" && canAccessAdminTab(access, "uploads") ? (
              <div className="space-y-8">
                <UploadsPanel />
                <BookPricesPanel
                  onEditPodcast={canAccessOccTab(access, "pricing") ? openPodcastEditor : undefined}
                />
              </div>
            ) : null}
            {tab === "owner" && occAccess ? (
              <div className="space-y-4">
                <p className="text-sm text-[#A1A1AA]">
                  Pricing, Master Sale, promos, and uploads — same Command Center as{" "}
                  <Link href="/account?tab=pricing&sub=manage" className="font-semibold text-white underline-offset-2 hover:underline">
                    /account
                  </Link>
                  .
                </p>
                <OwnerCommandCenter />
              </div>
            ) : null}
            {tab === "team" && owner ? <TeamPermissionsPanel /> : null}
            {tabs.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">No admin tabs available for this account.</p>
            ) : null}
          </div>
        </div>
      )}
    </SignInGate>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { canAccessAdminTab, hasAnyAdminAccess } from "@/lib/auth/permissions";
import { useAuth } from "@/components/auth-provider";
import { SignInGate } from "@/components/sign-in-gate";
import { UsersPanel } from "@/components/admin/users-panel";
import { UploadsPanel } from "@/components/admin/uploads-panel";
import { BookPricesPanel } from "@/components/admin/book-prices-panel";
import { BookingsPanel } from "@/components/admin/bookings-panel";
import { SubmissionsDesk } from "@/components/admin/submissions-desk";
import { cx } from "@/lib/format";

type TabId = "users" | "uploads" | "bookings" | "submissions";

export function AdminShell({ initialTab = "users" }: { initialTab?: TabId }) {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<TabId>(initialTab);

  const access = useMemo(
    () => ({ email: user?.email, permissions: user?.permissions }),
    [user?.email, user?.permissions],
  );

  const tabs = useMemo(
    () =>
      (
        [
          { id: "users" as const, label: "Users & Members" },
          { id: "uploads" as const, label: "Uploads" },
          { id: "bookings" as const, label: "Bookings" },
          { id: "submissions" as const, label: "Submissions & Live Desk" },
        ] as const
      ).filter((item) => canAccessAdminTab(access, item.id)),
    [access],
  );

  if (loading) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Checking admin access…</div>;
  }

  return (
    <SignInGate title="Sign in to access admin tools" description="Master Owner and granted team members only.">
      {!user || !hasAnyAdminAccess(access) ? (
        <section className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-semibold text-foreground">Admin access required</h1>
          <p className="mt-3 text-sm text-secondary">
            Your account does not have admin permissions. Contact the Master Owner.
          </p>
        </section>
      ) : (
        <div className={cx(tab === "submissions" ? "px-4 py-8" : "mx-auto max-w-7xl px-4 py-8")}>
          <div className={cx("flex flex-wrap items-start justify-between gap-4", tab === "submissions" && "mx-auto max-w-7xl")}>
            <div>
              <p className="text-xs font-semibold tracking-wide text-gold uppercase">Control room</p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Admin</h1>
            </div>
            {canAccessAdminTab(access, "live") ? (
              <Link
                href="/admin/live-react"
                className="inline-flex rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
              >
                Open Live Stage
              </Link>
            ) : null}
          </div>

          <div className={cx("mt-6 flex gap-2 overflow-x-auto border-b border-line pb-px", tab === "submissions" && "mx-auto max-w-7xl")}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cx(
                  "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition",
                  tab === item.id
                    ? "border-gold text-foreground"
                    : "border-transparent text-secondary hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className={cx("mt-6", tab === "submissions" && "mx-auto max-w-7xl")}>
            {tab === "users" && canAccessAdminTab(access, "users") ? <UsersPanel /> : null}
            {tab === "uploads" && canAccessAdminTab(access, "uploads") ? (
              <>
                <UploadsPanel />
                <BookPricesPanel />
              </>
            ) : null}
            {tab === "bookings" && canAccessAdminTab(access, "bookings") ? <BookingsPanel /> : null}
            {tab === "submissions" && canAccessAdminTab(access, "submissions") ? (
              <SubmissionsDesk embedded />
            ) : null}
            {tabs.length === 0 ? (
              <p className="text-sm text-muted">No admin tabs available for this account.</p>
            ) : null}
          </div>
        </div>
      )}
    </SignInGate>
  );
}

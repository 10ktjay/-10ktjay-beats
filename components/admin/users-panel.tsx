"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { hasPermission, type PermissionsMap } from "@/lib/auth/permissions";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import { cx } from "@/lib/format";
import { Banner, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";

type AdminUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  membershipTier: string;
  isBanned: boolean;
  bannedReason: string | null;
  permissions: PermissionsMap;
  stripeSubscriptionId: string | null;
  createdAt: string | null;
};

type ActivityPayload = {
  orders: Array<Record<string, unknown>>;
  reactions: Array<Record<string, unknown>>;
  qa: Array<Record<string, unknown>>;
  stories: Array<Record<string, unknown>>;
};

function tierBadge(tier: string) {
  const value = tier.toLowerCase();
  if (value === "vip") return "VIP";
  if (value === "insider") return "Insider";
  return "Free";
}

export function UsersPanel() {
  const { user } = useAuth();
  const canMembership = hasPermission(
    { email: user?.email, role: user?.role, permissions: user?.permissions },
    "moderation_users",
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [activityUser, setActivityUser] = useState<AdminUser | null>(null);
  const [activity, setActivity] = useState<ActivityPayload | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/users");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        users?: AdminUser[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load users.");
        return;
      }
      setUsers(data.users ?? []);
    } catch {
      setError("Could not reach users API.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((row) => {
      return (
        row.displayName.toLowerCase().includes(needle) ||
        row.email.toLowerCase().includes(needle)
      );
    });
  }, [users, query]);

  async function toggleBan(target: AdminUser) {
    setPendingId(target.id);
    setNote("");
    setError("");
    try {
      const response = await fetch("/api/admin/users/ban", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.id,
          ban: !target.isBanned,
          reason: target.isBanned ? undefined : "Banned by admin",
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Ban update failed.");
        return;
      }
      setNote(target.isBanned ? "User unbanned." : "User banned.");
      await load();
    } catch {
      setError("Ban request failed.");
    } finally {
      setPendingId(null);
    }
  }

  async function cancelMembership(target: AdminUser) {
    if (!canMembership) return;
    setPendingId(target.id);
    setNote("");
    setError("");
    try {
      const response = await fetch("/api/admin/memberships/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: target.id }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Cancel failed.");
        return;
      }
      setNote(data.message ?? "Membership cancelled.");
      await load();
    } catch {
      setError("Membership cancel failed.");
    } finally {
      setPendingId(null);
    }
  }

  async function openActivity(target: AdminUser) {
    setActivityUser(target);
    setActivity(null);
    setActivityLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${target.id}/activity`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        activity?: ActivityPayload;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.activity) {
        setError(data?.error ?? "Could not load activity.");
        return;
      }
      setActivity(data.activity);
    } catch {
      setError("Activity request failed.");
    } finally {
      setActivityLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-white sm:text-2xl">Users</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">Search by name or email. Ban, cancel membership, monitor activity.</p>
        </div>
        <button type="button" className={ghostButton} onClick={() => void load()}>
          Refresh
        </button>
      </div>

      <div className="mt-4">
        <label className="sr-only" htmlFor="admin-user-search">
          Search users
        </label>
        <input
          id="admin-user-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={inputClass}
          placeholder="Search display name or email"
          autoCapitalize="none"
          autoCorrect="off"
        />
      </div>

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
      {note ? (
        <div className="mt-4">
          <Banner tone="ok">{note}</Banner>
        </div>
      ) : null}

      <ul className="mt-5 space-y-3">
        {filtered.length === 0 ? (
          <li className={`${ADMIN_GLASS} px-4 py-8 text-center text-sm text-[#A1A1AA]`}>
            {users.length === 0 ? "No profiles yet." : "No matches."}
          </li>
        ) : (
          filtered.map((row) => (
            <li key={row.id} className={`${ADMIN_GLASS} p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-white">{row.displayName || "—"}</p>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase"
                      style={{ background: ADMIN_ACCENT }}
                    >
                      {tierBadge(row.membershipTier)}
                    </span>
                    {row.isBanned ? (
                      <span className="rounded-full border border-[#E11D2E]/50 px-2 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
                        Banned
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 truncate text-xs text-[#A1A1AA]">{row.email}</p>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Joined {(row.createdAt ?? "").slice(0, 10) || "—"} · {row.role}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={cx(ghostButton, "h-9 px-3 text-xs")}
                  disabled={pendingId === row.id}
                  onClick={() => void openActivity(row)}
                >
                  Activity
                </button>
                <button
                  type="button"
                  className={cx(ghostButton, "h-9 px-3 text-xs")}
                  disabled={pendingId === row.id}
                  onClick={() => void toggleBan(row)}
                >
                  {row.isBanned ? "Unban" : "Ban"}
                </button>
                {canMembership && row.membershipTier !== "free" ? (
                  <button
                    type="button"
                    className={cx(primaryButton, "h-9 border-0 px-3 text-xs")}
                    style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }}
                    disabled={pendingId === row.id}
                    onClick={() => void cancelMembership(row)}
                  >
                    Cancel membership
                  </button>
                ) : null}
              </div>
            </li>
          ))
        )}
      </ul>

      {activityUser ? (
        <div className="fixed inset-0 z-50 flex justify-end overflow-x-clip">
          <button
            type="button"
            className="absolute inset-0 bg-black/70"
            aria-label="Close activity"
            onClick={() => setActivityUser(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/[0.08] bg-[#0D0D0D]">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div>
                <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: ADMIN_ACCENT }}>
                  Monitor
                </p>
                <h3 className="font-display text-lg font-semibold text-white">
                  {activityUser.displayName || activityUser.email}
                </h3>
              </div>
              <button type="button" className="text-sm text-[#A1A1AA]" onClick={() => setActivityUser(null)}>
                Close
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm">
              {activityLoading ? <p className="text-[#A1A1AA]">Loading activity…</p> : null}
              {activity ? (
                <>
                  <ActivityBlock
                    title="Orders"
                    empty="No orders."
                    items={activity.orders.map((o) => String(o.order_number ?? o.id))}
                  />
                  <ActivityBlock
                    title="React submissions"
                    empty="No submissions."
                    items={activity.reactions.map((r) => `${r.track_title ?? "Track"} · ${r.status}`)}
                  />
                  <ActivityBlock
                    title="Q&A"
                    empty="No questions."
                    items={activity.qa.map((q) => `${q.topic}: ${String(q.question).slice(0, 80)}`)}
                  />
                  <ActivityBlock
                    title="Stories"
                    empty="No recent stories."
                    items={activity.stories.map((s) => `${s.status}: ${String(s.story_text).slice(0, 80)}`)}
                  />
                </>
              ) : null}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function ActivityBlock({ title, empty, items }: { title: string; empty: string; items: string[] }) {
  return (
    <section>
      <h4 className="text-xs font-semibold tracking-wide text-[#71717A] uppercase">{title}</h4>
      {items.length === 0 ? (
        <p className="mt-2 text-[#A1A1AA]">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item, index) => (
            <li
              key={`${title}-${index}`}
              className="rounded-xl border border-white/[0.08] bg-[#141414] px-3 py-2 text-[#D4D4D8]"
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

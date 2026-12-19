"use client";

import { useCallback, useEffect, useState } from "react";
import { hasPermission, type PermissionsMap } from "@/lib/auth/permissions";
import { cx } from "@/lib/format";
import { Banner, ghostButton, primaryButton } from "@/components/ui";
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

export function UsersPanel() {
  const { user } = useAuth();
  const canMembership = hasPermission(
    { email: user?.email, permissions: user?.permissions },
    "manage_memberships",
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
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
          <h2 className="font-display text-2xl font-semibold text-foreground">Users &amp; Members</h2>
          <p className="mt-1 text-sm text-secondary">Ban/unban, cancel memberships, and monitor activity.</p>
        </div>
        <button type="button" className={ghostButton} onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {error ? <div className="mt-4"><Banner tone="error">{error}</Banner></div> : null}
      {note ? <div className="mt-4"><Banner tone="ok">{note}</Banner></div> : null}

      <div className="mt-5 overflow-x-auto rounded-2xl border border-line bg-panel">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Tier</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted">
                  No profiles yet (or Supabase migration not applied).
                </td>
              </tr>
            ) : (
              users.map((row) => (
                <tr key={row.id} className="border-b border-line-soft last:border-b-0">
                  <td className="px-3 py-3">
                    <p className="font-semibold text-foreground">{row.displayName || "—"}</p>
                    <p className="text-xs text-muted">{row.email}</p>
                  </td>
                  <td className="px-3 py-3 text-secondary">{row.role}</td>
                  <td className="px-3 py-3 capitalize text-secondary">{row.membershipTier}</td>
                  <td className="px-3 py-3">
                    <span
                      className={cx(
                        "rounded-full border px-2 py-0.5 text-xs font-semibold",
                        row.isBanned ? "border-studio/50 text-studio" : "border-gold/40 text-gold",
                      )}
                    >
                      {row.isBanned ? "Banned" : "Active"}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className={cx(ghostButton, "h-8 px-3 text-xs")}
                        disabled={pendingId === row.id}
                        onClick={() => void openActivity(row)}
                      >
                        Activity
                      </button>
                      <button
                        type="button"
                        className={cx(ghostButton, "h-8 px-3 text-xs")}
                        disabled={pendingId === row.id}
                        onClick={() => void toggleBan(row)}
                      >
                        {row.isBanned ? "Unban" : "Ban"}
                      </button>
                      {canMembership && row.membershipTier !== "free" ? (
                        <button
                          type="button"
                          className={cx(primaryButton, "h-8 px-3 text-xs")}
                          disabled={pendingId === row.id}
                          onClick={() => void cancelMembership(row)}
                        >
                          Cancel membership
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {activityUser ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Close activity"
            onClick={() => setActivityUser(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-gold uppercase">Monitor</p>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {activityUser.displayName || activityUser.email}
                </h3>
              </div>
              <button type="button" className="text-sm text-secondary" onClick={() => setActivityUser(null)}>
                Close
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm">
              {activityLoading ? <p className="text-muted">Loading activity…</p> : null}
              {activity ? (
                <>
                  <ActivityBlock title="Orders" empty="No orders." items={activity.orders.map((o) => String(o.order_number ?? o.id))} />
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
      <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h4>
      {items.length === 0 ? (
        <p className="mt-2 text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="rounded-xl border border-line bg-canvas px-3 py-2 text-secondary">
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

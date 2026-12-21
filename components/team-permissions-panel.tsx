"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PERMISSION_CHECKLIST,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  allPermissionsEnabled,
  isOwnerAccount,
  normalizeRole,
  type PermissionsMap,
} from "@/lib/auth/permissions";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import { cx } from "@/lib/format";
import { Banner, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";

type TeamUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  permissions: PermissionsMap;
  membershipTier: string;
  isBanned: boolean;
  createdAt: string | null;
};

const glass = ADMIN_GLASS;
const accent = ADMIN_ACCENT;

export function TeamPermissionsPanel() {
  const { user } = useAuth();
  const owner = isOwnerAccount({ email: user?.email, role: user?.role });
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PermissionsMap>({});
  const [savedFlash, setSavedFlash] = useState(false);

  const load = useCallback(async (q?: string) => {
    setError("");
    try {
      const params = new URLSearchParams();
      if (q?.trim()) params.set("q", q.trim());
      const response = await fetch(`/api/owner/team${params.toString() ? `?${params}` : ""}`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        users?: TeamUser[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load team.");
        return;
      }
      setUsers(data.users ?? []);
    } catch {
      setError("Could not reach team API.");
    }
  }, []);

  useEffect(() => {
    if (owner) void load();
  }, [owner, load]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (owner) void load(query);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [query, owner, load]);

  const selected = useMemo(
    () => users.find((row) => row.id === selectedId) ?? null,
    [users, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setDraft({});
      return;
    }
    setDraft({ ...selected.permissions });
  }, [selected]);

  if (!owner) {
    return (
      <div className={`${glass} p-6 text-center`}>
        <h2 className="font-display text-xl font-semibold text-white">Team & Permissions</h2>
        <p className="mt-2 text-sm text-[#A1A1AA]">Owner role only.</p>
      </div>
    );
  }

  async function patch(action: "promote" | "revoke" | "permissions", target: TeamUser, permissions?: PermissionsMap) {
    setPendingId(target.id);
    setNote("");
    setError("");
    setSavedFlash(false);
    try {
      const response = await fetch("/api/owner/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.id,
          action,
          ...(permissions ? { permissions } : {}),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        user?: TeamUser;
        message?: string;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.user) {
        setError(data?.error ?? "Update failed.");
        return;
      }
      setUsers((prev) => prev.map((row) => (row.id === data.user!.id ? data.user! : row)));
      if (action === "permissions") {
        setSavedFlash(true);
        setNote("Saved!");
        window.setTimeout(() => setSavedFlash(false), 2000);
      } else {
        setNote(data.message ?? "Updated.");
      }
    } catch {
      setError("Request failed.");
    } finally {
      setPendingId(null);
    }
  }

  function toggleKey(key: (typeof PERMISSION_KEYS)[number]) {
    setDraft((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function selectAll() {
    setDraft(allPermissionsEnabled());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-white sm:text-2xl">Team & Permissions</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Promote admins and assign OCC / Admin section access. Owner role cannot be demoted.
          </p>
        </div>
        <button type="button" className={ghostButton} onClick={() => void load(query)}>
          Refresh
        </button>
      </div>

      <div>
        <label className="sr-only" htmlFor="team-user-search">
          Search profiles
        </label>
        <input
          id="team-user-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={inputClass}
          placeholder="Search display name or email"
          autoCapitalize="none"
          autoCorrect="off"
        />
      </div>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {note ? <Banner tone="ok">{note}</Banner> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ul className="space-y-2">
          {users.length === 0 ? (
            <li className={`${glass} px-4 py-8 text-center text-sm text-[#A1A1AA]`}>No profiles found.</li>
          ) : (
            users.map((row) => {
              const role = normalizeRole(row.role);
              const isTargetOwner = role === "owner" || isOwnerAccount({ email: row.email, role: row.role });
              const selectedRow = selectedId === row.id;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={cx(
                      glass,
                      "w-full p-4 text-left transition",
                      selectedRow ? "ring-1 ring-[#E11D2E]/60" : "hover:bg-white/[0.03]",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-white">{row.displayName}</p>
                      <span
                        className="rounded px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase"
                        style={{ background: isTargetOwner ? accent : role === "admin" ? "#9E1032" : "#3F3F46" }}
                      >
                        {role}
                      </span>
                      {row.isBanned ? (
                        <span className="rounded border border-[#E11D2E]/50 px-2 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
                          Banned
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-xs text-[#A1A1AA]">{row.email}</p>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className={`${glass} p-4 sm:p-5`}>
          {!selected ? (
            <p className="text-sm text-[#A1A1AA]">Select a profile to promote, revoke, or edit permissions.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{selected.displayName}</p>
                  <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">{selected.email}</p>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Role · {normalizeRole(selected.role)}
                    {selected.id === user?.id ? " · you" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {normalizeRole(selected.role) !== "owner" &&
                  !isOwnerAccount({ email: selected.email, role: selected.role }) ? (
                    normalizeRole(selected.role) === "admin" ? (
                      <button
                        type="button"
                        className={cx(ghostButton, "h-9 px-3 text-xs")}
                        disabled={pendingId === selected.id || selected.id === user?.id}
                        onClick={() => void patch("revoke", selected)}
                      >
                        Revoke Admin
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={cx(ghostButton, "h-9 px-3 text-xs")}
                        disabled={pendingId === selected.id || selected.id === user?.id}
                        onClick={() => void patch("promote", selected)}
                      >
                        Promote Admin
                      </button>
                    )
                  ) : (
                    <span className="text-xs font-semibold text-[#A1A1AA]">Owner — protected</span>
                  )}
                </div>
              </div>

              {normalizeRole(selected.role) === "owner" ||
              isOwnerAccount({ email: selected.email, role: selected.role }) ? (
                <p className="mt-4 text-sm text-[#A1A1AA]">
                  Owner accounts keep full site access. Permissions checklist does not apply.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold tracking-[0.14em] text-[#A1A1AA] uppercase">
                      Section permissions
                    </p>
                    <button
                      type="button"
                      className={cx(ghostButton, "h-8 px-3 text-xs")}
                      onClick={selectAll}
                      disabled={pendingId === selected.id}
                    >
                      Select All · Full Site Manager
                    </button>
                  </div>

                  <ul className="space-y-3">
                    {PERMISSION_CHECKLIST.map((group) => (
                      <li key={group.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                        <p className="text-sm font-semibold text-white">{group.label}</p>
                        <div className="mt-2 flex flex-col gap-2">
                          {group.keys.map((key) => (
                            <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-[#D4D4D8]">
                              <input
                                type="checkbox"
                                checked={Boolean(draft[key])}
                                onChange={() => toggleKey(key)}
                                className="size-4 rounded border-white/20 bg-transparent accent-[#E11D2E]"
                              />
                              <span>
                                {group.keys.length > 1
                                  ? key.endsWith("_view")
                                    ? "View"
                                    : key.endsWith("_edit")
                                      ? "Edit"
                                      : PERMISSION_LABELS[key]
                                  : "Access"}
                              </span>
                            </label>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={pendingId === selected.id || selected.id === user?.id}
                    className={cx(primaryButton, "border-0")}
                    style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${accent})` }}
                    onClick={() => void patch("permissions", selected, draft)}
                  >
                    {pendingId === selected.id ? "Saving…" : savedFlash ? "Saved!" : "Save Permissions"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

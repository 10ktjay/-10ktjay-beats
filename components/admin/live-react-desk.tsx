"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { canAccessAdminTab } from "@/lib/auth/permissions";
import type { MapArtist } from "@/lib/types";
import { cx } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { SignInGate } from "@/components/sign-in-gate";
import { Banner, primaryButton } from "@/components/ui";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading map…</div>,
});

type ReactionRow = {
  id: string;
  artist_name: string | null;
  track_title: string | null;
  genre: string | null;
  location: string | null;
  location_text?: string | null;
  lat?: number | null;
  lng?: number | null;
  bio: string | null;
  track_url: string | null;
  social_handle: string | null;
  status: string | null;
  created_at: string | null;
  completed_at: string | null;
  feedback_focus: string | null;
};

function toMapArtist(row: ReactionRow): MapArtist | null {
  if (row.lat == null || row.lng == null) return null;
  const text = (row.location_text || row.location)?.trim() || "Unknown";
  const [city, ...rest] = text.split(",").map((part) => part.trim());
  return {
    id: row.id,
    name: row.artist_name || "Artist",
    city: city || "Unknown",
    region: rest.join(", ") || "—",
    lat: row.lat,
    lng: row.lng,
    bio: row.bio || "",
    track: row.track_title || "Untitled",
    platform: "Instagram",
    handle: row.social_handle || "@artist",
    status: "In Queue",
  };
}

export function LiveReactDesk() {
  const { user, loading } = useAuth();
  const access = { email: user?.email, role: user?.role, permissions: user?.permissions };
  const [filter, setFilter] = useState<"queued" | "completed">("queued");
  const [rows, setRows] = useState<ReactionRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`/api/admin/reactions?filter=${filter}`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reactions?: ReactionRow[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load queue.");
        return;
      }
      setRows(data.reactions ?? []);
      if (!activeId && data.reactions?.[0]) setActiveId(data.reactions[0].id);
    } catch {
      setError("Queue request failed.");
    }
  }, [filter, activeId]);

  useEffect(() => {
    void load();
  }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = rows.find((row) => row.id === activeId) ?? null;
  const mapArtists = useMemo(() => {
    if (!active) return [];
    const pin = toMapArtist(active);
    return pin ? [pin] : [];
  }, [active]);

  async function markCompleted() {
    if (!active) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/reactions/${active.id}/complete`, { method: "PATCH" });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        next?: ReactionRow | null;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not complete.");
        return;
      }
      await load();
      if (data.next) setActiveId(data.next.id);
      else setActiveId(null);
    } catch {
      setError("Complete request failed.");
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading desk…</div>;
  }

  return (
    <SignInGate title="Sign in for Live Reaction Desk" description="Owner or Moderation & Users permission required.">
      {!canAccessAdminTab(access, "live") ? (
        <section className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-semibold text-foreground">Desk locked</h1>
          <p className="mt-3 text-sm text-secondary">You need Live Reaction Desk permission.</p>
        </section>
      ) : (
        <div className="min-h-[calc(100dvh-3.5rem)] bg-canvas">
          <div className="border-b border-line px-4 py-4">
            <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">On stream</p>
                <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Live Reaction Desk</h1>
              </div>
              <div className="flex gap-2">
                {(["queued", "completed"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setFilter(item);
                      setActiveId(null);
                    }}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold capitalize",
                      filter === item ? "border-gold bg-gold text-white" : "border-line text-secondary",
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error ? (
            <div className="mx-auto max-w-7xl px-4 pt-4">
              <Banner tone="error">{error}</Banner>
            </div>
          ) : null}

          <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <ul className="max-h-[70dvh] space-y-2 overflow-y-auto rounded-2xl border border-line bg-panel p-2">
              {rows.length === 0 ? (
                <li className="px-3 py-8 text-center text-sm text-muted">Queue empty.</li>
              ) : (
                rows.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(row.id)}
                      className={cx(
                        "w-full rounded-xl border px-3 py-3 text-left transition",
                        activeId === row.id
                          ? "border-gold bg-canvas"
                          : "border-transparent hover:border-line hover:bg-canvas",
                      )}
                    >
                      <p className="truncate text-sm font-semibold text-foreground">{row.track_title}</p>
                      <p className="truncate text-xs text-muted">
                        {row.artist_name} · {row.genre}
                      </p>
                    </button>
                  </li>
                ))
              )}
            </ul>

            {active ? (
              <div className="grid min-h-[70dvh] overflow-hidden rounded-2xl border border-line bg-panel lg:grid-cols-2">
                <div className="flex flex-col border-b border-line p-5 lg:border-r lg:border-b-0">
                  <p className="text-xs font-semibold tracking-wide text-gold uppercase">Now reacting</p>
                  <h2 className="mt-2 font-display text-3xl font-semibold text-foreground">{active.track_title}</h2>
                  <p className="mt-1 text-sm text-secondary">
                    {active.artist_name} · {active.genre} · {active.location}
                  </p>
                  <p className="mt-4 text-sm leading-6 text-secondary">{active.bio || "No bio provided."}</p>
                  <p className="mt-3 text-sm text-gold">{active.social_handle || "No shoutout handle"}</p>
                  {active.feedback_focus ? (
                    <p className="mt-2 text-xs text-muted">Focus: {active.feedback_focus}</p>
                  ) : null}

                  <div className="mt-6 rounded-xl border border-line bg-canvas p-3">
                    {active.track_url ? (
                      active.track_url.startsWith("http") ? (
                        <div className="space-y-3">
                          <audio controls className="w-full" src={active.track_url}>
                            <track kind="captions" />
                          </audio>
                          <a
                            href={active.track_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex text-sm font-semibold text-gold hover:underline"
                          >
                            Open link
                          </a>
                        </div>
                      ) : (
                        <audio controls className="w-full" src={active.track_url}>
                          <track kind="captions" />
                        </audio>
                      )
                    ) : (
                      <p className="text-sm text-muted">No playable URL on this submission.</p>
                    )}
                  </div>

                  {filter === "queued" ? (
                    <button
                      type="button"
                      className={cx(primaryButton, "mt-auto w-full py-4 text-base")}
                      disabled={pending}
                      onClick={() => void markCompleted()}
                    >
                      {pending ? "Saving…" : "Mark Completed"}
                    </button>
                  ) : (
                    <p className="mt-auto pt-6 text-sm text-muted">Completed {active.completed_at?.slice(0, 16) || ""}</p>
                  )}
                </div>

                <div className="relative min-h-[320px] bg-canvas">
                  {/* Keep LiveMap mounted for the selected row — marker layer only updates.
                      Remounting on filter/row changes re-triggers Leaflet init races. */}
                  <LiveMap
                    artists={mapArtists}
                    selectedId={mapArtists[0]?.id ?? null}
                    onSelect={() => undefined}
                    focusZoom={6}
                  />
                  {mapArtists.length === 0 ? (
                    <div className="absolute inset-0 grid place-items-center bg-canvas/90 px-6 text-center text-sm text-muted">
                      {(active.location_text || active.location)
                        ? "No pin yet — location needs lat/lng (run Live Desk geocode backfill)."
                        : "No location on this reaction."}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid min-h-[40dvh] place-items-center rounded-2xl border border-dashed border-line text-sm text-muted">
                Select a track from the queue.
              </div>
            )}
          </div>
        </div>
      )}
    </SignInGate>
  );
}

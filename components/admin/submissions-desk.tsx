"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { canAccessAdminTab } from "@/lib/auth/permissions";
import { hubPinToMapArtist, kindLabel, type HubKind, type HubPin } from "@/lib/hub";
import { cx } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { SignInGate } from "@/components/sign-in-gate";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";
import { MediaStage } from "@/components/media-stage";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading map…</div>,
});

type FilterId = "all" | "reactions" | "qa" | "stories" | "pending" | "completed";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "reactions", label: "Reactions" },
  { id: "qa", label: "Q&A" },
  { id: "stories", label: "Stories" },
  { id: "pending", label: "Pending" },
  { id: "completed", label: "Completed" },
];

export function SubmissionsDesk({
  streamSafe = false,
  embedded = false,
}: {
  streamSafe?: boolean;
  embedded?: boolean;
}) {
  const { user, loading } = useAuth();
  const access = { email: user?.email, permissions: user?.permissions };
  const [filter, setFilter] = useState<FilterId>(streamSafe ? "pending" : "all");
  const [items, setItems] = useState<HubPin[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const allowed =
    canAccessAdminTab(access, "submissions") || canAccessAdminTab(access, "live");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`/api/admin/hub?filter=${filter}`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        items?: HubPin[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load submissions.");
        return;
      }
      const next = data.items ?? [];
      setItems(next);
      setActiveKey((current) => {
        if (current && next.some((item) => `${item.kind}:${item.id}` === current)) return current;
        return next[0] ? `${next[0].kind}:${next[0].id}` : null;
      });
    } catch {
      setError("Submissions request failed.");
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const active = items.find((item) => `${item.kind}:${item.id}` === activeKey) ?? null;
  const mapArtists = useMemo(() => {
    if (!active) return [];
    const pin = hubPinToMapArtist({
      ...active,
      lat: active.lat ?? 39.5,
      lng: active.lng ?? -96,
    });
    return pin ? [pin] : [];
  }, [active]);

  async function runAction(action: "complete" | "approve" | "hide" | "reject" | "answer") {
    if (!active) return;
    const target = active;
    const targetKey = `${target.kind}:${target.id}`;
    setPending(true);
    setError("");
    try {
      const response =
        action === "complete"
          ? await fetch("/api/admin/submissions/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: target.id, kind: target.kind as HubKind }),
            })
          : await fetch("/api/admin/hub", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: target.id,
                kind: target.kind as HubKind,
                action,
                answer: action === "answer" ? answer : undefined,
              }),
            });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? `Mark Completed failed (${response.status}).`);
        return;
      }

      if (action === "complete") {
        const completedAt = new Date().toISOString();
        if (filter === "pending") {
          const remaining = items.filter((item) => `${item.kind}:${item.id}` !== targetKey);
          setItems(remaining);
          setActiveKey(remaining[0] ? `${remaining[0].kind}:${remaining[0].id}` : null);
        } else {
          setItems((prev) =>
            prev.map((item) =>
              `${item.kind}:${item.id}` === targetKey
                ? { ...item, status: "completed", completedAt }
                : item,
            ),
          );
        }
        setAnswer("");
      } else if (action === "answer" || action === "approve") {
        setAnswer("");
      }

      await load();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  if (loading && !embedded) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading desk…</div>;
  }

  const desk = !allowed ? (
    <section className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="font-display text-2xl font-semibold text-foreground">Desk locked</h1>
      <p className="mt-3 text-sm text-secondary">You need Submissions or Live Desk permission.</p>
    </section>
  ) : (
    <div className={streamSafe ? "min-h-[calc(100dvh-3.5rem)] bg-canvas" : ""}>
      {!embedded ? (
        <div className={cx(streamSafe ? "border-b border-line px-4 py-4" : "mb-4")}>
          <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">
                {streamSafe ? "On stream" : "Moderation"}
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
                {streamSafe ? "Live Submissions Desk" : "Submissions & Live Desk"}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cx(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold",
                    filter === item.id ? "border-gold bg-gold text-white" : "border-line text-secondary",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cx(
                "rounded-full border px-3 py-1.5 text-xs font-semibold",
                filter === item.id ? "border-gold bg-gold text-white" : "border-line text-secondary",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <div className={cx("pt-2", !embedded && "mx-auto max-w-7xl px-4")}>
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      <div
        className={cx(
          "grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]",
          !embedded && "mx-auto max-w-7xl px-4 py-4",
        )}
      >
        <ul className="max-h-[70dvh] space-y-2 overflow-y-auto rounded-2xl border border-line bg-panel p-2">
          {items.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted">Queue empty.</li>
          ) : (
            items.map((item) => {
              const key = `${item.kind}:${item.id}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setActiveKey(key)}
                    className={cx(
                      "w-full rounded-xl border px-3 py-3 text-left transition",
                      activeKey === key
                        ? "border-gold bg-canvas"
                        : "border-transparent hover:border-line hover:bg-canvas",
                    )}
                  >
                    <p className="text-[10px] font-semibold tracking-wide text-gold uppercase">
                      {kindLabel(item.kind)}
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="truncate text-xs text-muted">
                      {item.authorName || "Anonymous"} ·{" "}
                      {item.status === "completed" || Boolean(item.completedAt) ? (
                        <span className="font-semibold text-[#C81D48]">Completed</span>
                      ) : (
                        item.status
                      )}
                    </p>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        {active ? (
          <div className="grid min-h-[70dvh] overflow-hidden rounded-2xl border border-line bg-panel lg:grid-cols-2">
            <div className="flex flex-col border-b border-line p-5 lg:border-r lg:border-b-0">
              <p className="text-xs font-semibold tracking-wide text-gold uppercase">
                {kindLabel(active.kind)} · Now on stage
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-foreground">{active.title}</h2>
              <p className="mt-1 text-sm text-secondary">
                {active.authorName || "Anonymous"}
                {active.locationText ? ` · ${active.locationText}` : ""}
                {active.topic ? ` · ${active.topic}` : ""}
              </p>
              {active.handle ? <p className="mt-2 text-sm text-gold">{active.handle}</p> : null}
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-secondary">{active.body}</p>

              <div className="mt-6">
                <MediaStage media={active.media} />
              </div>

              {active.kind === "qa" ? (
                <div className="mt-4">
                  <Field label="Reply / Answer">
                    <textarea
                      className={cx(inputClass, "min-h-24")}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Write the public answer…"
                    />
                  </Field>
                  <button
                    type="button"
                    className={cx(primaryButton, "mt-3 w-full")}
                    disabled={pending || answer.trim().length < 2}
                    onClick={() => void runAction("answer")}
                  >
                    Publish answer
                  </button>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                {active.kind === "story" ? (
                  <>
                    <button
                      type="button"
                      className="rounded-full border border-line px-3 py-2 text-xs font-semibold text-secondary hover:border-gold hover:text-foreground"
                      disabled={pending}
                      onClick={() => void runAction("approve")}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-line px-3 py-2 text-xs font-semibold text-secondary hover:border-gold hover:text-foreground"
                      disabled={pending}
                      onClick={() => void runAction("hide")}
                    >
                      Hide
                    </button>
                  </>
                ) : null}
                {active.kind === "qa" ? (
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-2 text-xs font-semibold text-secondary hover:border-gold hover:text-foreground"
                    disabled={pending}
                    onClick={() => void runAction("hide")}
                  >
                    Hide
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                className={cx(primaryButton, "mt-auto w-full py-4 text-base")}
                disabled={pending}
                onClick={() => void runAction("complete")}
              >
                {pending ? "Saving…" : "Mark Completed"}
              </button>
            </div>

            <div className="relative min-h-[320px] bg-canvas">
              <LiveMap
                artists={mapArtists}
                selectedId={mapArtists[0]?.id ?? null}
                onSelect={() => undefined}
                focusZoom={6}
              />
            </div>
          </div>
        ) : (
          <div className="grid min-h-[40dvh] place-items-center rounded-2xl border border-dashed border-line text-sm text-muted">
            Select a submission from the queue.
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) return desk;

  return (
    <SignInGate
      title="Sign in for Submissions Desk"
      description="Owner or submissions / live desk permission required."
    >
      {desk}
    </SignInGate>
  );
}

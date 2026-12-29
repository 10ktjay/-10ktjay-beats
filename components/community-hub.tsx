"use client";

import dynamic from "next/dynamic";
import {
  Suspense,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PACKAGES, SHOUTOUT_PLATFORMS, packageRushLines, packageTurnaroundLabel } from "@/lib/catalog";
import {
  genresForReactionCategory,
  UNIVERSAL_CATEGORIES,
} from "@/lib/community-options";
import { MoviesTvSuggestions } from "@/components/movies-tv-suggestions";
import { StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { DISCORD_INVITE_URL, PATREON_URL, SITE_BOOKING_NOTE } from "@/lib/community";
import {
  hubPinIsPubliclyDone,
  hubPinQueueLabels,
  hubPinToMapArtist,
  kindLabel,
  type HubKind,
  type HubPin,
} from "@/lib/hub";
import { cx, isEmail, isHttpUrl, money } from "@/lib/format";
import { PUBLIC_ACCEPT } from "@/lib/safe-upload";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { LocationAutocomplete, type LocationValue } from "@/components/location-autocomplete";
import { LinkLivePreview } from "@/components/link-live-preview";
import { MediaStage } from "@/components/media-stage";
import { TipJarButton } from "@/components/tip-jar";
import { SoftErrorBoundary } from "@/components/soft-error-boundary";

const CYCLE_SECONDS = 12;
const FREE_PARTICIPATION_NOTE =
  "You don't need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out.";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading map…</div>,
});

type TabId = "submit" | "qa" | "stories" | "movies" | "feed";
type MapFilter = "all" | "reactions" | "qa" | "stories";
type SubmitType = HubKind;

function parseTab(value: string | null): TabId {
  if (value === "qa" || value === "stories" || value === "feed" || value === "submit" || value === "movies") {
    return value;
  }
  if (value === "react") return "submit";
  return "submit";
}

export function CommunityHub() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading hub…</div>}>
      <CommunityHubInner />
    </Suspense>
  );
}

function CommunityHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));
  const [mapFilter, setMapFilter] = useState<MapFilter>("all");
  const [pins, setPins] = useState<HubPin[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedError, setFeedError] = useState("");
  const [feedWarning, setFeedWarning] = useState("");
  const [cyclePlaying, setCyclePlaying] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(CYCLE_SECONDS);
  const cycleDeadlineRef = useRef(Date.now() + CYCLE_SECONDS * 1000);
  const [submitType, setSubmitType] = useState<SubmitType>(
    tab === "qa" ? "qa" : tab === "stories" ? "story" : "reaction",
  );

  useEffect(() => {
    if (tab === "qa") setSubmitType("qa");
    if (tab === "stories") setSubmitType("story");
    if (tab === "submit") setSubmitType("reaction");
  }, [tab]);

  useEffect(() => {
    const filter =
      mapFilter === "all" ? "all" : mapFilter === "reactions" ? "reactions" : mapFilter === "qa" ? "qa" : "stories";
    let cancelled = false;
    setFeedError("");
    setFeedWarning("");
    void fetch(`/api/hub/feed?filter=${filter}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          ok?: boolean;
          pins?: HubPin[];
          error?: string;
          warnings?: string[];
          partialErrors?: string[];
        } | null;
        if (cancelled) return;
        if (!response.ok || !data?.ok) {
          setPins([]);
          setSelectedId(null);
          setFeedError(
            data?.error
              ? `${response.status}: ${data.error}`
              : `Feed failed (${response.status}).`,
          );
          return;
        }
        const nextPins = (data.pins ?? [])
          .filter((pin): pin is HubPin => Boolean(pin?.id && pin?.kind))
          .map((pin) => ({
            ...pin,
            title: pin.title ?? "Untitled",
            body: pin.body ?? "",
            locationText: pin.locationText ?? "",
            media: Array.isArray(pin.media) ? pin.media : [],
            status: pin.status ?? "",
            createdAt: pin.createdAt ?? "",
          }));
        setPins(nextPins);
        // Prefer first plottable pin so rotation + preview stay in sync with the map.
        let firstMapId: string | null = null;
        for (const pin of nextPins) {
          try {
            const artist = hubPinToMapArtist(pin);
            if (artist) {
              firstMapId = artist.id;
              break;
            }
          } catch {
            /* skip */
          }
        }
        setSelectedId(firstMapId ?? (nextPins[0] ? `${nextPins[0].kind}:${nextPins[0].id}` : null));
        cycleDeadlineRef.current = Date.now() + CYCLE_SECONDS * 1000;
        setSecondsLeft(CYCLE_SECONDS);
        const notes = [...(data.warnings ?? []), ...(data.partialErrors ?? [])];
        if (notes.length) setFeedWarning(notes.join(" · "));
      })
      .catch(() => {
        if (!cancelled) {
          setPins([]);
          setSelectedId(null);
          setFeedError("Could not reach the Reactions feed. Check your connection and try again.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mapFilter]);

  const queueLabels = useMemo(() => hubPinQueueLabels(pins), [pins]);

  const mapArtists = useMemo(() => {
    // Never fall back to catalog demo artists on the public map.
    // Skip any pin that throws or lacks finite coords — one bad row must not crash /react.
    const out: NonNullable<ReturnType<typeof hubPinToMapArtist>>[] = [];
    for (const pin of pins) {
      try {
        const artist = hubPinToMapArtist(pin);
        if (artist) {
          out.push({
            ...artist,
            queueLabel: queueLabels.get(artist.id) ?? artist.status,
          });
        }
      } catch {
        /* skip */
      }
    }
    return out;
  }, [pins, queueLabels]);

  const visibleIds = useMemo(() => mapArtists.map((artist) => artist.id), [mapArtists]);
  const selectedPin = pins.find((pin) => `${pin.kind}:${pin.id}` === selectedId) ?? null;
  const selectedMedia = Array.isArray(selectedPin?.media) ? selectedPin.media : [];
  const selectedQueueLabel = selectedPin
    ? queueLabels.get(`${selectedPin.kind}:${selectedPin.id}`) ?? null
    : null;

  function resetCycleTimer() {
    cycleDeadlineRef.current = Date.now() + CYCLE_SECONDS * 1000;
    setSecondsLeft(CYCLE_SECONDS);
  }

  function pauseCycle() {
    setCyclePlaying(false);
  }

  function selectFromPin(id: string) {
    setSelectedId(id);
    pauseCycle();
    resetCycleTimer();
  }

  function stepVisible(delta: number) {
    if (!visibleIds.length) return;
    const current = selectedId && visibleIds.includes(selectedId) ? selectedId : visibleIds[0];
    const idx = Math.max(0, visibleIds.indexOf(current));
    const next = visibleIds[(idx + delta + visibleIds.length) % visibleIds.length];
    setSelectedId(next);
    resetCycleTimer();
  }

  // Keep selection inside the filtered visible set when pins change.
  useEffect(() => {
    if (!visibleIds.length) return;
    if (!selectedId || !visibleIds.includes(selectedId)) {
      setSelectedId(visibleIds[0]);
      resetCycleTimer();
    }
  }, [visibleIds, selectedId]);

  // 12s auto-cycle through filtered map pins.
  useEffect(() => {
    if (!cyclePlaying || visibleIds.length < 2) return;
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((cycleDeadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (Date.now() < cycleDeadlineRef.current) return;
      setSelectedId((current) => {
        const idx = Math.max(0, visibleIds.indexOf(current ?? ""));
        return visibleIds[(idx + 1) % visibleIds.length];
      });
      cycleDeadlineRef.current = Date.now() + CYCLE_SECONDS * 1000;
      setSecondsLeft(CYCLE_SECONDS);
    }, 250);
    return () => window.clearInterval(tick);
  }, [cyclePlaying, visibleIds]);

  function setTab(next: TabId) {
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "submit") params.delete("tab");
      else params.set("tab", next);
      const query = params.toString();
      router.replace(query ? `/react?${query}` : "/react");
    });
  }

  function setFilter(next: MapFilter) {
    startTransition(() => {
      setMapFilter(next);
    });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <StudioHeaderShell src="/images/sections/reactions.jpg">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Reactions</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        One map for reactions, Q&amp;A, and anonymous stories — with audio, video, photos, and links. Names stay optional.
        Anyone can submit. Tory still dips into free submissions sometimes.
      </p>
      <p className="mt-2 max-w-2xl text-sm text-secondary">{FREE_PARTICIPATION_NOTE}</p>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Discord: #music-beats-and-samples, #reaction-and-movie-picks, #qa-and-story-times, #anon-stories, #ballot-picks.{" "}
        {SITE_BOOKING_NOTE}
      </p>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Direct links:{" "}
        <a href="/reactions/movies-tv" className="font-semibold text-gold hover:underline">
          Movies &amp; TV Shows
        </a>
        {" · "}
        <a href="/qa" className="font-semibold text-gold hover:underline">
          Q&amp;A
        </a>
        {" · "}
        <a href="/story-times" className="font-semibold text-gold hover:underline">
          Story Times
        </a>
        {" · "}
        <a href="/anon-stories" className="font-semibold text-gold hover:underline">
          Anonymous Stories
        </a>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={PATREON_URL} target="_blank" rel="noreferrer" className={primaryButton}>
          Join Patreon Free
        </a>
        <a href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer" className={ghostButton}>
          Open Discord
        </a>
        <TipJarButton
          source="react"
          className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-4 text-sm font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
        />
      </div>
      </StudioHeaderShell>

      {feedError ? (
        <div className="mt-4">
          <Banner tone="error">{feedError}</Banner>
        </div>
      ) : null}
      {feedWarning && !feedError ? (
        <div className="mt-4">
          <Banner tone="ok">{feedWarning}</Banner>
        </div>
      ) : null}

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2">
          {(
            [
              { id: "all", label: "All" },
              { id: "reactions", label: "Reactions" },
              { id: "qa", label: "Q&A" },
              { id: "stories", label: "Stories" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                mapFilter === item.id ? "border-gold bg-gold text-white" : "border-line text-secondary",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="h-[22rem] lg:h-[28rem]">
            {/* Keep map mounted across All/Reactions/Q&A/Stories — remounting MapContainer
                re-triggers Leaflet "Map container is already initialized" and the soft boundary. */}
            <SoftErrorBoundary label="react-map" resetKey={mapFilter}>
              <LiveMap
                artists={mapArtists}
                selectedId={selectedId ?? mapArtists[0]?.id ?? null}
                onSelect={selectFromPin}
                focusZoom={selectedPin && mapArtists.some((a) => a.id === `${selectedPin.kind}:${selectedPin.id}`) ? 5 : 4}
              />
            </SoftErrorBoundary>
          </div>
          <aside className="border-t border-line p-4 lg:border-t-0 lg:border-l">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted tabular-nums">
                {visibleIds.length > 1
                  ? cyclePlaying
                    ? `Next in ${secondsLeft}s`
                    : "Paused"
                  : visibleIds.length === 1
                    ? "1 pin"
                    : "No pins"}
              </p>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Previous pin"
                  disabled={visibleIds.length < 2}
                  onClick={() => stepVisible(-1)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-secondary transition hover:text-foreground disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  aria-label={cyclePlaying ? "Pause auto-cycle" : "Play auto-cycle"}
                  disabled={visibleIds.length < 2}
                  onClick={() => {
                    if (cyclePlaying) {
                      pauseCycle();
                    } else {
                      setCyclePlaying(true);
                      resetCycleTimer();
                    }
                  }}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-secondary transition hover:text-foreground disabled:opacity-40"
                >
                  {cyclePlaying ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  aria-label="Next pin"
                  disabled={visibleIds.length < 2}
                  onClick={() => stepVisible(1)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-secondary transition hover:text-foreground disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
            {selectedPin ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">{kindLabel(selectedPin.kind)}</p>
                  {selectedQueueLabel ? (
                    <span className="rounded-full bg-[#C81D48]/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#C81D48] uppercase">
                      {selectedQueueLabel}
                    </span>
                  ) : null}
                </div>
                <h2 className="font-display text-xl font-semibold text-foreground">
                  {selectedPin.title || "Untitled"}
                </h2>
                <p className="text-xs text-muted">{selectedPin.locationText || "No location"}</p>
                <p className="text-sm leading-6 text-secondary line-clamp-6">{selectedPin.body || ""}</p>
                <p className="text-xs text-muted">{selectedPin.authorName || "Anonymous"}</p>
                <SoftErrorBoundary label="react-media">
                  <MediaStage media={selectedMedia.slice(0, 2)} onMediaPlay={pauseCycle} />
                </SoftErrorBoundary>
              </div>
            ) : (
              <p className="text-sm text-muted">Select a pin to preview the submission.</p>
            )}
          </aside>
        </div>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-line pb-px">
        {(
          [
            { id: "submit", label: "Submit / React" },
            { id: "movies", label: "Movies & TV Shows" },
            { id: "qa", label: "Q&A" },
            { id: "stories", label: "Anonymous Stories" },
            { id: "feed", label: "Feed & Map" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cx(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold",
              tab === item.id ? "border-gold text-foreground" : "border-transparent text-secondary",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "submit" || tab === "qa" || tab === "stories" ? (
          <>
            {tab === "submit" ? <FullReviewCard /> : null}
            <HubSubmitForm
              forcedType={tab === "qa" ? "qa" : tab === "stories" ? "story" : undefined}
              submitType={submitType}
              setSubmitType={setSubmitType}
            />
          </>
        ) : null}
        {tab === "feed" ? (
          <HubFeed
            pins={pins}
            queueLabels={queueLabels}
            onSelect={(pin) => selectFromPin(`${pin.kind}:${pin.id}`)}
          />
        ) : null}
        {tab === "movies" ? <MoviesTvSuggestions /> : null}
      </div>
    </div>
  );
}

function HubFeed({
  pins,
  queueLabels,
  onSelect,
}: {
  pins: HubPin[];
  queueLabels: Map<string, string>;
  onSelect: (pin: HubPin) => void;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {pins.length === 0 ? <li className="text-sm text-muted">No public items yet.</li> : null}
      {pins.map((pin) => {
        const label = queueLabels.get(`${pin.kind}:${pin.id}`) ?? (hubPinIsPubliclyDone(pin) ? "Completed" : null);
        return (
          <li key={`${pin.kind}-${pin.id}`}>
            <button
              type="button"
              onClick={() => onSelect(pin)}
              className="h-full w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 text-left backdrop-blur-xl transition hover:border-[#C81D48]/40"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-[#C81D48] uppercase">{kindLabel(pin.kind)}</p>
                {label ? (
                  <span className="rounded-full bg-[#C81D48]/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#C81D48] uppercase">
                    {label}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 font-semibold text-[#F3F4F6]">{pin.title}</p>
              <p className="mt-1 line-clamp-3 text-sm text-[#D1D5DB]">{pin.body}</p>
              <p className="mt-2 text-xs text-muted">
                {pin.authorName || "Anonymous"} · {pin.locationText || "—"}
              </p>
              {Array.isArray(pin.media) && pin.media.length ? (
                <div className="mt-3" onClick={(event) => event.stopPropagation()}>
                  <SoftErrorBoundary label="feed-media">
                    <MediaStage media={pin.media.slice(0, 1)} />
                  </SoftErrorBoundary>
                </div>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function HubSubmitForm({
  forcedType,
  submitType,
  setSubmitType,
}: {
  forcedType?: SubmitType;
  submitType: SubmitType;
  setSubmitType: (type: SubmitType) => void;
}) {
  const type = forcedType ?? submitType;
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [receipt, setReceipt] = useState("");
  const [pending, setPending] = useState(false);
  const [showName, setShowName] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [rightsCleared, setRightsCleared] = useState(false);
  const [externalLink, setExternalLink] = useState("");
  const [mediaFiles, setMediaFiles] = useState<FileList | null>(null);
  const [location, setLocation] = useState<LocationValue>({ label: "", lat: null, lng: null });

  const [artistName, setArtistName] = useState("");
  const [trackTitle, setTrackTitle] = useState("");
  const [category, setCategory] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Music / Music Video");
  const [genre, setGenre] = useState("");
  const [bio, setBio] = useState("");
  const [platform, setPlatform] = useState("");
  const [handle, setHandle] = useState("");
  const [consent, setConsent] = useState<"" | "public" | "private">("");
  const [email, setEmail] = useState("");

  const [topic, setTopic] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Other");
  const [question, setQuestion] = useState("");
  const [storyText, setStoryText] = useState("");
  const genreOptions = genresForReactionCategory(category);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setReceipt("");

    if (externalLink.trim() && !isHttpUrl(externalLink)) {
      return setError("Links need to start with http:// or https://.");
    }

    if (type === "reaction") {
      if (!rightsCleared) return setError("Confirm rights for your media/links.");
      if (!artistName.trim()) return setError("Add the artist name.");
      if (!trackTitle.trim()) return setError("Add a title.");
      if (!category) return setError("Pick a category.");
      if (genreOptions && !genre) return setError("Pick a genre.");
      if (!platform) return setError("Pick a shoutout platform.");
      if (consent !== "public" && consent !== "private") return setError("Choose consent.");
      if (consent === "private" && !isEmail(email)) return setError("Private feedback needs an email.");
      if (!mediaFiles?.length && !externalLink.trim()) return setError("Add media or a link.");
    } else if (type === "qa") {
      if (!question.trim()) return setError("Add your question.");
      if (showName && !authorName.trim()) return setError("Add a name or uncheck include name.");
      if ((mediaFiles?.length || externalLink.trim()) && !rightsCleared) {
        return setError("Confirm rights for media/links.");
      }
    } else {
      if (!storyText.trim()) return setError("Add your story.");
      if (showName && !authorName.trim()) return setError("Add a name or uncheck include name.");
      if ((mediaFiles?.length || externalLink.trim()) && !rightsCleared) {
        return setError("Confirm rights for media/links.");
      }
    }

    setPending(true);
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      const { classifySafeUpload } = await import("@/lib/safe-upload");
      const folder = type === "reaction" ? "reactions" : "misc";
      const media: Array<{
        type: "audio" | "video" | "image";
        url: string;
        r2_key: string;
        mime: string;
        name: string;
      }> = [];

      if (mediaFiles?.length) {
        for (const file of Array.from(mediaFiles)) {
          const safe = classifySafeUpload(file);
          if (!safe.ok) {
            setError(safe.error);
            return;
          }
          const uploaded = await uploadFileDirectToR2(file, folder);
          media.push({
            type: safe.kind,
            url: uploaded.url,
            r2_key: uploaded.key,
            mime: safe.contentType,
            name: file.name,
          });
        }
      }

      const shared = {
        rightsCleared,
        showName,
        authorName: showName ? authorName.trim() : "",
        location: location.label.trim(),
        locationText: location.label.trim(),
        lat: location.lat,
        lng: location.lng,
        externalLink: externalLink.trim() || undefined,
        media,
      };

      let response: Response;
      if (type === "reaction") {
        response = await fetch("/api/reactions/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...shared,
            artistName: artistName.trim(),
            trackTitle: trackTitle.trim(),
            category,
            genre: genre || "Other",
            bio: bio.trim(),
            platform,
            handle: handle.trim(),
            trackUrl: externalLink.trim(),
            consent,
            email: consent === "private" ? email.trim() : "",
          }),
        });
      } else if (type === "qa") {
        response = await fetch("/api/reactions/qa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...shared,
            topic,
            question: question.trim(),
          }),
        });
      } else {
        response = await fetch("/api/reactions/story", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...shared,
            storyText: storyText.trim(),
            topic,
          }),
        });
      }

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        receipt?: string;
        queuePosition?: number;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "Couldn’t submit that.")}`);
        return;
      }
      setSuccess(data.message ?? "Submitted.");
      if (data.receipt) setReceipt(data.receipt);
      else if (data.queuePosition) setReceipt(`You're #${data.queuePosition} in line`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t reach the studio desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-6">
      {type === "reaction" ? (
        <div>
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Beat review submissions</p>
          <p className="mt-2 text-sm text-secondary">{FREE_PARTICIPATION_NOTE}</p>
        </div>
      ) : (
        <p className="text-sm text-secondary">{FREE_PARTICIPATION_NOTE}</p>
      )}
      {!forcedType ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "reaction", label: "Reaction" },
              { id: "qa", label: "Q&A" },
              { id: "story", label: "Anonymous Story" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubmitType(item.id)}
              className={cx(
                "rounded-full border px-3 py-1.5 text-xs font-semibold",
                type === item.id ? "border-[#C81D48] bg-[#C81D48] text-white" : "border-white/12 text-[#D1D5DB]",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {type === "reaction" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Artist name" htmlFor="artist">
            <input id="artist" className={inputClass} value={artistName} onChange={(e) => setArtistName(e.target.value)} />
          </Field>
          <Field label="Title" htmlFor="title">
            <input id="title" className={inputClass} value={trackTitle} onChange={(e) => setTrackTitle(e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="reaction-category">
            <select
              id="reaction-category"
              className={inputClass}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as (typeof UNIVERSAL_CATEGORIES)[number]);
                setGenre("");
              }}
            >
              {UNIVERSAL_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          {genreOptions ? (
            <Field label="Genre" htmlFor="genre">
              <select id="genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
                <option value="">Pick genre</option>
                {genreOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Shoutout platform" htmlFor="platform">
            <select id="platform" className={inputClass} value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="">Platform</option>
              {SHOUTOUT_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Handle" htmlFor="handle">
            <input id="handle" className={inputClass} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Tell a little bit about yourself" htmlFor="bio" hint="Optional">
              <textarea id="bio" className={`${inputClass} min-h-24`} value={bio} onChange={(e) => setBio(e.target.value)} />
            </Field>
          </div>
          <fieldset className="sm:col-span-2 space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-secondary uppercase">Consent</legend>
            <label className="flex gap-2 text-sm text-[#D1D5DB]">
              <input type="radio" checked={consent === "public"} onChange={() => setConsent("public")} className="accent-[#C81D48]" />
              Public feature + map pin
            </label>
            <label className="flex gap-2 text-sm text-[#D1D5DB]">
              <input type="radio" checked={consent === "private"} onChange={() => setConsent("private")} className="accent-[#C81D48]" />
              Private email feedback only
            </label>
            {consent === "private" ? (
              <input
                type="email"
                className={inputClass}
                placeholder="you@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            ) : null}
          </fieldset>
        </div>
      ) : null}

      {type === "qa" ? (
        <div className="space-y-4">
          <Field label="Category" htmlFor="topic">
            <select
              id="topic"
              className={inputClass}
              value={topic}
              onChange={(e) => setTopic(e.target.value as (typeof UNIVERSAL_CATEGORIES)[number])}
            >
              {UNIVERSAL_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Your question" htmlFor="question">
            <textarea id="question" className={`${inputClass} min-h-28`} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </Field>
        </div>
      ) : null}

      {type === "story" ? (
        <div className="space-y-4">
          <Field label="Category" htmlFor="story-topic">
            <select
              id="story-topic"
              className={inputClass}
              value={topic}
              onChange={(e) => setTopic(e.target.value as (typeof UNIVERSAL_CATEGORIES)[number])}
            >
              {UNIVERSAL_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Your story" htmlFor="story">
            <textarea id="story" className={`${inputClass} min-h-36`} value={storyText} onChange={(e) => setStoryText(e.target.value)} />
          </Field>
        </div>
      ) : null}

      <Field
        label="Location (City, State / Country — no street address)"
        htmlFor="location"
        hint={type === "qa" ? "Optional for Q&A — helps place a pin if answered publicly." : "Start typing to pick a place for the map pin."}
      >
        <LocationAutocomplete id="location" value={location} onChange={setLocation} />
      </Field>

      {(type === "qa" || type === "story") && (
        <>
          <p className="text-xs leading-5 text-muted">Giving your name is completely optional.</p>
          <label className="flex items-start gap-3 text-sm text-[#D1D5DB]">
            <input
              type="checkbox"
              checked={showName}
              onChange={(e) => setShowName(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#C81D48]"
            />
            <span>I want to include my name</span>
          </label>
          {showName ? (
            <Field label="Name / Alias" htmlFor="alias">
              <input id="alias" className={inputClass} value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
            </Field>
          ) : null}
        </>
      )}

      <Field label="External link (YouTube, TikTok, SoundCloud, Spotify…)" htmlFor="link" hint="Optional if you upload a file">
        <input
          id="link"
          className={inputClass}
          value={externalLink}
          onChange={(e) => setExternalLink(e.target.value)}
          placeholder="https://"
        />
        <LinkLivePreview url={externalLink} />
      </Field>

      <Field label="Upload audio / video / photos" htmlFor="media" hint="mp3 wav m4a aac ogg · mp4 mov webm · jpg png webp · max 80 MB">
        <input
          id="media"
          type="file"
          multiple
          accept={PUBLIC_ACCEPT}
          onChange={(e) => setMediaFiles(e.target.files)}
          className="block w-full text-sm text-[#D1D5DB] file:mr-3 file:rounded-md file:border-0 file:bg-[#C81D48] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
        />
      </Field>

      <label className="flex items-start gap-3 rounded-xl border border-white/12 bg-black/30 p-3 text-sm leading-6 text-[#D1D5DB]">
        <input
          type="checkbox"
          checked={rightsCleared}
          onChange={(e) => setRightsCleared(e.target.checked)}
          className="mt-1 h-4 w-4 accent-[#C81D48]"
        />
        <span>
          I confirm I own or have cleared rights to any uploaded media or linked content, and that submitting does not
          transfer ownership.
        </span>
      </label>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="ok">{success}</Banner> : null}
      {receipt ? (
        <p className="rounded-xl border border-[#C81D48]/35 bg-[#C81D48]/10 px-3 py-2 text-sm font-semibold text-[#F3F4F6]">
          {receipt}
        </p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
        {pending ? "Sending…" : `Submit ${type === "qa" ? "question" : type === "story" ? "story" : "reaction"}`}
      </button>
    </form>
  );
}

function FullReviewCard() {
  const pack = PACKAGES.find((item) => item.id === "full-review");
  if (!pack) return null;
  return (
    <div className="mx-auto mb-6 max-w-3xl rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-5">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Paid feedback</p>
      <div className="mt-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">{pack.name}</h2>
          <p className="mt-1 text-sm leading-6 text-secondary">{pack.summary}</p>
        </div>
        <p className="shrink-0 font-display text-lg font-bold text-[#E11D2E]">{money(pack.price)}</p>
      </div>
      <p className="mt-2 text-xs text-secondary">
        {packageRushLines(packageTurnaroundLabel(pack), pack.rush).standard}
        {" · "}
        {packageRushLines(packageTurnaroundLabel(pack), pack.rush).rush}
      </p>
      <Link
        href="/book?tab=mix&package=full-review"
        className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white"
      >
        Book Full Review
      </Link>
    </div>
  );
}

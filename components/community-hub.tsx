"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ARTISTS, FEEDBACK_FOCUSES, GENRES, SHOUTOUT_PLATFORMS } from "@/lib/catalog";
import { hubPinToMapArtist, kindLabel, type HubKind, type HubPin } from "@/lib/hub";
import { cx, isEmail, isHttpUrl } from "@/lib/format";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";
import { MediaStage } from "@/components/media-stage";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading map…</div>,
});

type TabId = "submit" | "qa" | "stories" | "feed";
type MapFilter = "all" | "reactions" | "qa" | "stories";
type SubmitType = HubKind;

const QA_TOPICS = ["Mixing", "Beats", "Industry", "General"] as const;

function parseTab(value: string | null): TabId {
  if (value === "qa" || value === "stories" || value === "feed" || value === "submit") return value;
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
    void fetch(`/api/hub/feed?filter=${filter}`)
      .then((r) => r.json())
      .then((data: { ok?: boolean; pins?: HubPin[] }) => {
        if (data.ok) {
          setPins(data.pins ?? []);
          if (data.pins?.[0]) setSelectedId(`${data.pins[0].kind}:${data.pins[0].id}`);
        }
      })
      .catch(() => undefined);
  }, [mapFilter]);

  const mapArtists = useMemo(() => {
    const fromHub = pins.map(hubPinToMapArtist).filter(Boolean);
    if (fromHub.length) return fromHub as NonNullable<ReturnType<typeof hubPinToMapArtist>>[];
    return ARTISTS;
  }, [pins]);

  const selectedPin = pins.find((pin) => `${pin.kind}:${pin.id}` === selectedId) ?? null;

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "submit") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    router.replace(query ? `/react?${query}` : "/react");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community hub</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">React · Q&amp;A · Stories</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        One map for reactions, answered questions, and moderated anonymous stories — with audio, video, photos, and links.
      </p>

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
              onClick={() => setMapFilter(item.id)}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                mapFilter === item.id ? "border-gold bg-gold text-ink" : "border-line text-secondary",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="h-[22rem] lg:h-[28rem]">
            <LiveMap
              artists={mapArtists}
              selectedId={selectedId ?? mapArtists[0]?.id ?? null}
              onSelect={setSelectedId}
              focusZoom={selectedPin ? 5 : 4}
            />
          </div>
          <aside className="border-t border-line p-4 lg:border-t-0 lg:border-l">
            {selectedPin ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-wide text-gold uppercase">{kindLabel(selectedPin.kind)}</p>
                <h2 className="font-display text-xl font-semibold text-foreground">{selectedPin.title}</h2>
                <p className="text-xs text-muted">{selectedPin.locationText || "No location"}</p>
                <p className="text-sm leading-6 text-secondary line-clamp-6">{selectedPin.body}</p>
                <p className="text-xs text-muted">{selectedPin.authorName || "Anonymous"}</p>
                <MediaStage media={selectedPin.media.slice(0, 2)} />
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
          <HubSubmitForm
            forcedType={tab === "qa" ? "qa" : tab === "stories" ? "story" : undefined}
            submitType={submitType}
            setSubmitType={setSubmitType}
          />
        ) : null}
        {tab === "feed" ? <HubFeed pins={pins} onSelect={(pin) => setSelectedId(`${pin.kind}:${pin.id}`)} /> : null}
      </div>
    </div>
  );
}

function HubFeed({ pins, onSelect }: { pins: HubPin[]; onSelect: (pin: HubPin) => void }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {pins.length === 0 ? <li className="text-sm text-muted">No public items yet.</li> : null}
      {pins.map((pin) => (
        <li key={`${pin.kind}-${pin.id}`}>
          <button
            type="button"
            onClick={() => onSelect(pin)}
            className="h-full w-full rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-gold/40"
          >
            <p className="text-[11px] font-semibold tracking-wide text-gold uppercase">{kindLabel(pin.kind)}</p>
            <p className="mt-1 font-semibold text-foreground">{pin.title}</p>
            <p className="mt-1 line-clamp-3 text-sm text-secondary">{pin.body}</p>
            <p className="mt-2 text-xs text-muted">
              {pin.authorName || "Anonymous"} · {pin.locationText || "—"}
            </p>
          </button>
        </li>
      ))}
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
  const [pending, setPending] = useState(false);
  const [showName, setShowName] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [rightsCleared, setRightsCleared] = useState(false);
  const [externalLink, setExternalLink] = useState("");
  const [mediaFiles, setMediaFiles] = useState<FileList | null>(null);

  // Reaction fields
  const [artistName, setArtistName] = useState("");
  const [trackTitle, setTrackTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [platform, setPlatform] = useState("");
  const [handle, setHandle] = useState("");
  const [focus, setFocus] = useState("");
  const [consent, setConsent] = useState<"" | "public" | "private">("");
  const [email, setEmail] = useState("");

  // QA / story
  const [topic, setTopic] = useState<(typeof QA_TOPICS)[number]>("General");
  const [question, setQuestion] = useState("");
  const [storyText, setStoryText] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (externalLink && !isHttpUrl(externalLink)) {
      return setError("Links need to start with http:// or https://.");
    }

    const body = new FormData();
    if (externalLink.trim()) body.set("externalLink", externalLink.trim());
    if (mediaFiles) {
      Array.from(mediaFiles).forEach((file) => body.append("media", file));
    }
    body.set("rightsCleared", rightsCleared ? "true" : "false");
    body.set("showName", showName ? "true" : "false");
    if (showName) body.set("authorName", authorName.trim());

    if (type === "reaction") {
      if (!rightsCleared) return setError("Confirm rights for your media/links.");
      if (artistName.trim().length < 2) return setError("Add the artist name.");
      if (trackTitle.trim().length < 2) return setError("Add a title.");
      if (!genre) return setError("Pick a genre.");
      if (location.trim().length < 2) return setError("Add city/state or city/country.");
      if (bio.trim().length < 8) return setError("Add a short bio.");
      if (!platform || handle.trim().length < 2) return setError("Add a shoutout handle.");
      if (!focus) return setError("Pick a feedback focus.");
      if (consent !== "public" && consent !== "private") return setError("Choose consent.");
      if (consent === "private" && !isEmail(email)) return setError("Private feedback needs an email.");
      if (!mediaFiles?.length && !externalLink.trim()) return setError("Add media or a link.");
    } else if (type === "qa") {
      if (question.trim().length < 8) return setError("Question needs at least 8 characters.");
      if (showName && authorName.trim().length < 2) return setError("Add a name or uncheck include name.");
      if ((mediaFiles?.length || externalLink) && !rightsCleared) {
        return setError("Confirm rights for media/links.");
      }
    } else {
      if (storyText.trim().length < 20) return setError("Story needs at least 20 characters.");
      if (location.trim().length < 2) return setError("Add a city and state/country.");
      if (showName && authorName.trim().length < 2) return setError("Add a name or uncheck include name.");
      if ((mediaFiles?.length || externalLink) && !rightsCleared) {
        return setError("Confirm rights for media/links.");
      }
    }

    setPending(true);
    try {
      let response: Response;
      if (type === "reaction") {
        body.set("artistName", artistName.trim());
        body.set("trackTitle", trackTitle.trim());
        body.set("genre", genre);
        body.set("location", location.trim());
        body.set("bio", bio.trim());
        body.set("platform", platform);
        body.set("handle", handle.trim());
        body.set("focus", focus);
        body.set("trackUrl", externalLink.trim());
        body.set("consent", consent);
        body.set("email", consent === "private" ? email.trim() : "");
        response = await fetch("/api/reactions", { method: "POST", body });
      } else if (type === "qa") {
        body.set("topic", topic);
        body.set("question", question.trim());
        body.set("locationText", location.trim());
        response = await fetch("/api/qa", { method: "POST", body });
      } else {
        body.set("storyText", storyText.trim());
        body.set("locationText", location.trim());
        body.set("topic", topic);
        response = await fetch("/api/stories", { method: "POST", body });
      }

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Submit failed.");
        return;
      }
      setSuccess(data.message ?? "Submitted.");
    } catch {
      setError("Could not submit. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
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
                type === item.id ? "border-gold bg-gold text-ink" : "border-line text-secondary",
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
          <Field label="Genre" htmlFor="genre">
            <select id="genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">Pick genre</option>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Feedback focus" htmlFor="focus">
            <select id="focus" className={inputClass} value={focus} onChange={(e) => setFocus(e.target.value)}>
              <option value="">Pick focus</option>
              {FEEDBACK_FOCUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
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
            <input id="handle" className={inputClass} value={handle} onChange={(e) => setHandle(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Short bio" htmlFor="bio">
              <textarea id="bio" className={inputClass + " min-h-24"} value={bio} onChange={(e) => setBio(e.target.value)} />
            </Field>
          </div>
          <fieldset className="sm:col-span-2 space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-secondary uppercase">Consent</legend>
            <label className="flex gap-2 text-sm text-secondary">
              <input type="radio" checked={consent === "public"} onChange={() => setConsent("public")} className="accent-gold" />
              Public feature + map pin
            </label>
            <label className="flex gap-2 text-sm text-secondary">
              <input type="radio" checked={consent === "private"} onChange={() => setConsent("private")} className="accent-gold" />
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
          <Field label="Topic" htmlFor="topic">
            <select id="topic" className={inputClass} value={topic} onChange={(e) => setTopic(e.target.value as (typeof QA_TOPICS)[number])}>
              {QA_TOPICS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Your question" htmlFor="question">
            <textarea id="question" className={inputClass + " min-h-28"} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </Field>
        </div>
      ) : null}

      {type === "story" ? (
        <Field label="Your story" htmlFor="story">
          <textarea id="story" className={inputClass + " min-h-36"} value={storyText} onChange={(e) => setStoryText(e.target.value)} />
        </Field>
      ) : null}

      <Field
        label="Location (City, State / Country — no street address)"
        htmlFor="location"
        hint={type === "qa" ? "Optional for Q&A — helps place a pin if answered publicly." : undefined}
      >
        <input
          id="location"
          className={inputClass}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Atlanta, GA"
          required={type !== "qa"}
        />
      </Field>

      {(type === "qa" || type === "story") && (
        <>
          <p className="text-xs leading-5 text-muted">Giving your name is completely optional.</p>
          <label className="flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              checked={showName}
              onChange={(e) => setShowName(e.target.checked)}
              className="mt-1 h-4 w-4 accent-gold"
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

      <Field label="External link (YouTube, TikTok, SoundCloud, Spotify…)" htmlFor="link">
        <input
          id="link"
          className={inputClass}
          value={externalLink}
          onChange={(e) => setExternalLink(e.target.value)}
          placeholder="https://"
        />
      </Field>

      <Field label="Upload audio / video / photos" htmlFor="media">
        <input
          id="media"
          type="file"
          multiple
          accept="audio/*,video/*,image/*,.mp3,.wav,.m4a,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
          onChange={(e) => setMediaFiles(e.target.files)}
          className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
        />
      </Field>

      <label className="flex items-start gap-3 border border-line bg-canvas p-3 text-sm leading-6 text-secondary">
        <input
          type="checkbox"
          checked={rightsCleared}
          onChange={(e) => setRightsCleared(e.target.checked)}
          className="mt-1 h-4 w-4 accent-gold"
        />
        <span>
          I confirm I own or have cleared rights to any uploaded media or linked content, and that submitting does not
          transfer ownership.
        </span>
      </label>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="ok">{success}</Banner> : null}
      <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
        {pending ? "Sending…" : `Submit ${type === "qa" ? "question" : type === "story" ? "story" : "reaction"}`}
      </button>
    </form>
  );
}

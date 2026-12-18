"use client";

import dynamic from "next/dynamic";
import { useState, type FormEvent } from "react";
import { ARTISTS, FEEDBACK_FOCUSES, GENRES, SHOUTOUT_PLATFORMS, socialHref } from "@/lib/catalog";
import { cx, isEmail, isHttpUrl } from "@/lib/format";
import type { MapStatus } from "@/lib/types";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-sm text-muted">Loading the live map…</div>
  ),
});

type Consent = "" | "public" | "private";

export function ReactStudio() {
  const [selectedId, setSelectedId] = useState<string | null>(ARTISTS[0]?.id ?? null);
  const selected = ARTISTS.find((artist) => artist.id === selectedId) ?? null;
  const [artistName, setArtistName] = useState("");
  const [trackTitle, setTrackTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [platform, setPlatform] = useState("");
  const [handle, setHandle] = useState("");
  const [focus, setFocus] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState<Consent>("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (artistName.trim().length < 2) return setError("Add the artist name.");
    if (trackTitle.trim().length < 2) return setError("Add the track title.");
    if (!genre) return setError("Pick a genre.");
    if (location.trim().length < 2) return setError("Add a city and state, or a city and country.");
    if (bio.trim().length < 8) return setError("Add a short bio.");
    if (bio.trim().length > 240) return setError("Keep the bio to 240 characters.");
    if (!platform) return setError("Pick a shoutout platform.");
    if (handle.trim().length < 2) return setError("Add the social handle.");
    if (!focus) return setError("Pick a feedback focus.");
    if (!file && !trackUrl.trim()) return setError("Add a track URL or upload the song.");
    if (trackUrl.trim() && !isHttpUrl(trackUrl)) return setError("Track links need to start with http:// or https://.");
    if (file && file.size > 30 * 1024 * 1024) return setError("That file is over 30 MB. Paste a link instead.");
    if (consent !== "public" && consent !== "private") return setError("Choose a consent option. It is required.");
    if (consent === "private" && !isEmail(email)) return setError("Private feedback needs an email.");

    const body = new FormData();
    body.set("artistName", artistName.trim());
    body.set("trackTitle", trackTitle.trim());
    body.set("genre", genre);
    body.set("location", location.trim());
    body.set("bio", bio.trim());
    body.set("platform", platform);
    body.set("handle", handle.trim());
    body.set("focus", focus);
    body.set("trackUrl", trackUrl.trim());
    body.set("consent", consent);
    body.set("email", consent === "private" ? email.trim() : "");
    if (file) body.set("track", file);

    setPending(true);
    try {
      const response = await fetch("/api/reactions", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "The react desk did not accept that. Try again.");
        return;
      }
      setSuccess(data.message ?? "Submission received.");
    } catch {
      setError("Could not reach the react desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Live reactions</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Listen & React</h1>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-white/50 sm:text-base">
        Consented artists show up as gold pins. Private submissions stay off the map and come back by email.
      </p>

      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="h-[28rem] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
          <LiveMap artists={ARTISTS} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <ArtistCard artist={selected} />
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {ARTISTS.map((artist) => (
          <button
            key={artist.id}
            type="button"
            onClick={() => setSelectedId(artist.id)}
            aria-pressed={artist.id === selectedId}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-200 active:scale-[0.98]",
              artist.id === selectedId
                ? "border-accent bg-accent/15 text-accent"
                : "border-white/[0.08] text-white/50 hover:border-white/30 hover:text-foreground",
            )}
          >
            {artist.city}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-12 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:p-6">
        <h2 className="font-display text-2xl font-semibold">Send a song</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          City and state, or city and country. Do not include a street address.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Artist name" htmlFor="artist-name">
            <input id="artist-name" value={artistName} onChange={(event) => setArtistName(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Track title" htmlFor="track-title">
            <input id="track-title" value={trackTitle} onChange={(event) => setTrackTitle(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Genre" htmlFor="track-genre">
            <select id="track-genre" value={genre} onChange={(event) => setGenre(event.target.value)} className={inputClass}>
              <option value="">Select a genre</option>
              {GENRES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location" htmlFor="location" hint="City, State / Country only.">
            <input id="location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Atlanta, GA" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Short bio" htmlFor="bio" hint={`${bio.length} / 240`}>
            <textarea
              id="bio"
              value={bio}
              maxLength={240}
              rows={3}
              onChange={(event) => setBio(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Shoutout social" htmlFor="platform">
            <select id="platform" value={platform} onChange={(event) => setPlatform(event.target.value)} className={inputClass}>
              <option value="">Platform</option>
              {SHOUTOUT_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Handle" htmlFor="handle">
            <input id="handle" value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@yourname" className={inputClass} />
          </Field>
          <Field label="Feedback focus" htmlFor="focus">
            <select id="focus" value={focus} onChange={(event) => setFocus(event.target.value)} className={inputClass}>
              <option value="">What should 10KTJay listen for?</option>
              {FEEDBACK_FOCUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Track URL" htmlFor="track-url" hint="Paste a link, or upload the file instead.">
            <input id="track-url" value={trackUrl} onChange={(event) => setTrackUrl(event.target.value)} placeholder="https://" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Or upload the track" htmlFor="track-file">
            <input
              id="track-file"
              type="file"
              accept=".wav,.mp3,.aif,.aiff,.flac,audio/*"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="block w-full text-sm text-white/50 file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
            />
          </Field>
        </div>

        <fieldset className="mt-6 space-y-3">
          <legend className="text-sm font-semibold">Consent</legend>
          <ConsentOption
            checked={consent === "public"}
            onChange={() => setConsent("public")}
            title="I Consent — Feature My Song & Map Pin"
            detail="Public reaction plus a live map pin after review."
          />
          <ConsentOption
            checked={consent === "private"}
            onChange={() => setConsent("private")}
            title="I Do Not Consent — Private Email Feedback Only"
            detail="No map pin. Feedback stays in a private email."
          />
        </fieldset>

        {consent === "private" ? (
          <div className="mt-4">
            <Field label="Email for private feedback" htmlFor="private-email" hint="Required when the map pin stays hidden.">
              <input
                id="private-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        ) : null}

        <div className="mt-5 space-y-3">
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
            {pending ? "Sending…" : "Submit for Listen & React"}
          </button>
        </div>
      </form>
    </div>
  );
}

function ArtistCard({ artist }: { artist: (typeof ARTISTS)[number] | null }) {
  if (!artist) {
    return (
      <aside className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-5 text-sm text-muted backdrop-blur-xl">
        Select a pin to read the artist card.
      </aside>
    );
  }
  return (
    <aside className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-foreground">{artist.name}</h2>
        <StatusBadge status={artist.status} />
      </div>
      <p className="mt-1 text-sm text-accent">
        {artist.city}, {artist.region}
      </p>
      <p className="mt-3 text-sm leading-6 text-white/50">{artist.bio}</p>
      <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-white/40 uppercase">Track</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{artist.track}</p>
      <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-white/40 uppercase">Shoutout</p>
      <a
        href={socialHref(artist.platform, artist.handle)}
        target="_blank"
        rel="noreferrer"
        className="mt-1 inline-flex text-sm font-semibold text-accent transition hover:text-amber"
      >
        {artist.platform} {artist.handle}
      </a>
    </aside>
  );
}

function StatusBadge({ status }: { status: MapStatus }) {
  const live = status === "In Queue";
  const tone =
    status === "Premiered"
      ? "border-accent/40 bg-accent text-ink"
      : status === "Reacted"
        ? "border-white/10 bg-white/10 text-white/70"
        : status === "Scheduled"
          ? "border-accent/30 bg-accent/15 text-accent"
          : "border-studio/40 bg-studio/15 text-red-100";
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-bold tracking-wide uppercase", tone)}>
      {live ? <span className="status-live-dot" aria-hidden="true" /> : null}
      {live ? "In Queue" : status}
    </span>
  );
}

function ConsentOption({
  checked,
  onChange,
  title,
  detail,
}: {
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={cx(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition duration-200",
        checked ? "border-accent bg-accent/10" : "border-white/[0.08] bg-black/30 hover:border-white/25",
      )}
    >
      <input type="radio" name="consent" checked={checked} onChange={onChange} className="mt-1 h-4 w-4 accent-accent" />
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted">{detail}</span>
      </span>
    </label>
  );
}

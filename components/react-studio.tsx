"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type FormEvent } from "react";
import { ARTISTS, FEEDBACK_FOCUSES, GENRES, SHOUTOUT_PLATFORMS, socialHref } from "@/lib/catalog";
import type { ReactSubmission } from "@/lib/account-data";
import { cx, isEmail, isHttpUrl } from "@/lib/format";
import type { MapStatus } from "@/lib/types";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";
import { fetchPublicReactions } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/client";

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
  const [rightsCleared, setRightsCleared] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [publicPins, setPublicPins] = useState<ReactSubmission[]>([]);

  useEffect(() => {
    const client = createClientOrNull();
    if (!client) return;
    let active = true;
    fetchPublicReactions(client)
      .then((rows) => {
        if (active) setPublicPins(rows);
      })
      .catch(() => {
        /* keep mock map artists */
      });
    return () => {
      active = false;
    };
  }, []);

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
    if (!rightsCleared) {
      return setError("Confirm you own or have cleared rights to the audio you are submitting.");
    }

    setPending(true);
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      let trackKey: string | undefined;
      let trackUrlUploaded: string | undefined;
      let trackName: string | undefined;
      let trackMime: string | undefined;
      if (file) {
        const uploaded = await uploadFileDirectToR2(file, "reactions");
        trackKey = uploaded.key;
        trackUrlUploaded = uploaded.url;
        trackName = file.name;
        trackMime = uploaded.contentType;
      }

      const response = await fetch("/api/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          artistName: artistName.trim(),
          trackTitle: trackTitle.trim(),
          genre,
          location: location.trim(),
          bio: bio.trim(),
          platform,
          handle: handle.trim(),
          focus,
          trackUrl: trackUrl.trim(),
          consent,
          email: consent === "private" ? email.trim() : "",
          rightsCleared: true,
          trackKey,
          trackUrlUploaded,
          trackName,
          trackMime,
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "The react desk did not accept that.")}`);
        return;
      }
      setSuccess(data.message ?? "Submission received.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the react desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Live reactions</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Listen & React</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Consented artists show as gold pins. Private submissions stay off the map and come back by email.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="h-[28rem] overflow-hidden border border-line bg-panel">
          <LiveMap artists={ARTISTS} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <ArtistCard artist={selected} />
      </div>

      {publicPins.length ? (
        <div className="mt-4 rounded-2xl border border-line bg-panel p-4">
          <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Public consented queue</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {publicPins.slice(0, 9).map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm">
                <p className="font-semibold text-foreground">{item.trackTitle}</p>
                <p className="text-xs text-muted">
                  {item.submittedAt} · {item.status}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 flex gap-2 overflow-x-auto border-b border-line pb-3">
        {ARTISTS.map((artist) => (
          <button
            key={artist.id}
            type="button"
            onClick={() => setSelectedId(artist.id)}
            aria-pressed={artist.id === selectedId}
            className={cx(
              "shrink-0 rounded-md border px-3 py-1 text-xs font-semibold transition",
              artist.id === selectedId
                ? "border-gold bg-panel text-gold"
                : "border-line text-secondary hover:text-foreground",
            )}
          >
            {artist.city}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-6 border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-xl font-semibold text-foreground">Send a song</h2>
        <p className="mt-1 text-sm text-muted">City and state, or city and country. Do not include a street address.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
            <textarea id="bio" value={bio} maxLength={240} rows={3} onChange={(event) => setBio(event.target.value)} className={inputClass} />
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
              <option value="">What should 10K listen for?</option>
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
              className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
            />
          </Field>
        </div>

        <fieldset className="mt-5 space-y-2">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">Consent</legend>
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
          <p className="pt-1 text-xs leading-5 text-muted">
            Submitting a track for reaction does not transfer any rights. Any collaboration that comes from a stream
            still needs a signed split sheet before release.
          </p>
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

        <label className="mt-5 flex items-start gap-3 border border-line bg-canvas p-3 text-sm leading-6 text-secondary">
          <input
            type="checkbox"
            checked={rightsCleared}
            onChange={(event) => setRightsCleared(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
            required
          />
          <span>
            I confirm I own or have cleared all rights to this audio (including samples and featured artists) and that
            submitting it for Listen &amp; React does not transfer ownership.
          </span>
        </label>

        <div className="mt-5 space-y-3">
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success) || !rightsCleared}>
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
      <aside className="border border-dashed border-line bg-panel p-4 text-sm text-muted">
        Select a pin to read the artist card.
      </aside>
    );
  }
  return (
    <aside className="border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-foreground">{artist.name}</h2>
        <StatusBadge status={artist.status} />
      </div>
      <p className="mt-1 text-sm text-gold">
        {artist.city}, {artist.region}
      </p>
      <p className="mt-3 text-sm leading-6 text-secondary">{artist.bio}</p>
      <p className="mt-4 text-xs font-semibold tracking-wide text-muted uppercase">Track</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{artist.track}</p>
      <p className="mt-4 text-xs font-semibold tracking-wide text-muted uppercase">Shoutout</p>
      <a
        href={socialHref(artist.platform, artist.handle)}
        target="_blank"
        rel="noreferrer"
        className="mt-1 inline-flex text-sm font-semibold text-gold hover:underline"
      >
        {artist.platform} {artist.handle}
      </a>
    </aside>
  );
}

function StatusBadge({ status }: { status: MapStatus }) {
  const live = status === "In Queue";
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-bold tracking-wide uppercase",
        live ? "border-studio/50 text-studio" : "border-line text-secondary",
      )}
    >
      {live ? <span className="status-live-dot" aria-hidden="true" /> : null}
      {status}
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
        "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition",
        checked ? "border-gold bg-background" : "border-line bg-background hover:border-secondary",
      )}
    >
      <input type="radio" name="consent" checked={checked} onChange={onChange} className="mt-1 h-4 w-4 accent-gold" />
      <span>
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted">{detail}</span>
      </span>
    </label>
  );
}

"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { MapArtist } from "@/lib/types";
import { PATREON_FREE_PARTICIPATION_NOTE } from "@/lib/community";
import { UNIVERSAL_CATEGORIES } from "@/lib/community-options";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

const LiveMap = dynamic(() => import("@/components/live-map"), {
  ssr: false,
  loading: () => <div className="grid h-64 place-items-center text-sm text-muted">Loading map…</div>,
});

type Story = {
  id: string;
  story_text: string;
  location_text: string;
  lat: number | null;
  lng: number | null;
  author_name: string | null;
  show_name: boolean;
  created_at: string;
};

export function StoriesView() {
  const [stories, setStories] = useState<Story[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [storyText, setStoryText] = useState("");
  const [topic, setTopic] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Other");
  const [locationText, setLocationText] = useState("");
  const [showName, setShowName] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void fetch("/api/stories")
      .then((r) => r.json())
      .then((data: { ok?: boolean; stories?: Story[] }) => {
        if (data.ok) {
          setStories(data.stories ?? []);
          if (data.stories?.[0]) setSelectedId(data.stories[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  const artists: MapArtist[] = useMemo(
    () =>
      stories
        .filter((story) => story.lat != null && story.lng != null)
        .map((story) => {
          const [city, ...rest] = story.location_text.split(",").map((p) => p.trim());
          return {
            id: story.id,
            name: story.show_name && story.author_name ? story.author_name : "Anonymous",
            city: city || "Unknown",
            region: rest.join(", ") || "—",
            lat: story.lat as number,
            lng: story.lng as number,
            bio: story.story_text.slice(0, 160),
            track: "Story",
            platform: "Instagram",
            handle: "@story",
            status: "Premiered" as const,
          };
        }),
    [stories],
  );

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    setPending(true);
    try {
      const response = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyText,
          locationText,
          showName,
          topic,
          authorName: showName ? authorName : undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Submit failed.");
        return;
      }
      setNote(data.message ?? "Submitted for moderation.");
      setStoryText("");
      setLocationText("");
      setShowName(false);
      setAuthorName("");
    } catch {
      setError("Could not submit story.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Anonymous Stories</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Studio nights, music journeys, late-night moments — plotted by city on the dark map. Stories are moderated before
        they go live. Anyone can submit. Patreon members get first dibs. Drop stories in #anon-stories.
      </p>
      <p className="mt-2 max-w-2xl text-sm text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="h-80 lg:h-[28rem]">
            <LiveMap artists={artists} selectedId={selectedId} onSelect={setSelectedId} focusZoom={4} />
          </div>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto">
            {stories.length === 0 ? (
              <li className="px-4 py-8 text-sm text-muted">No approved stories yet.</li>
            ) : (
              stories.map((story) => (
                <li key={story.id}>
                  <button
                    type="button"
                    className="w-full px-4 py-3 text-left hover:bg-row-hover"
                    onClick={() => setSelectedId(story.id)}
                  >
                    <p className="text-xs text-gold">{story.location_text}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-secondary">{story.story_text}</p>
                    <p className="mt-1 text-xs text-muted">
                      {story.show_name && story.author_name ? story.author_name : "Anonymous"}
                    </p>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>

        <form onSubmit={onSubmit} className="h-fit space-y-4 rounded-2xl border border-line bg-panel p-4">
          <h2 className="font-display text-xl font-semibold text-foreground">Share a story</h2>
          <Field label="Category" htmlFor="story-category">
            <select
              id="story-category"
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
            <textarea
              id="story"
              className={inputClass + " min-h-36"}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              required
            />
          </Field>
          <Field label="Location (City, State / Country — no street address)" htmlFor="loc">
            <input
              id="loc"
              className={inputClass}
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="Atlanta, GA"
              required
            />
          </Field>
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
              <input
                id="alias"
                className={inputClass}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
              />
            </Field>
          ) : null}
          {error ? <Banner tone="error">{error}</Banner> : null}
          {note ? <Banner tone="ok">{note}</Banner> : null}
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Sending…" : "Submit story"}
          </button>
        </form>
      </div>
    </div>
  );
}

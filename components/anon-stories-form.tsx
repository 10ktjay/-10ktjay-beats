"use client";

import { useState, type FormEvent } from "react";
import { PATREON_FREE_PARTICIPATION_NOTE } from "@/lib/community";
import { PATREON_FIRST_DIBS_NOTE, UNIVERSAL_CATEGORIES } from "@/lib/community-options";
import { STUDIO_IMAGES, StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

export function AnonStoriesForm() {
  const [category, setCategory] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Other");
  const [storyText, setStoryText] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (!storyText.trim()) return setError("Add your story.");

    setPending(true);
    try {
      const response = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyText: storyText.trim(),
          topic: category,
          strictAnonymous: true,
          showName: false,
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
      setNote("Your anonymous story is in!");
      setStoryText("");
    } catch {
      setError("Could not submit story.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <StudioHeaderShell src={STUDIO_IMAGES.storyTimes}>
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Anonymous Stories</h1>
      <p className="mt-2 text-sm text-secondary">
        Strictly anonymous — no name field. {PATREON_FIRST_DIBS_NOTE} Drop stories in #anon-stories.
      </p>
      <p className="mt-2 text-sm text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>
      </StudioHeaderShell>

      <form
        onSubmit={onSubmit}
        className="mt-6 space-y-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-6"
      >
        <Field label="Category" htmlFor="anon-category">
          <select
            id="anon-category"
            className={inputClass}
            value={category}
            onChange={(e) => setCategory(e.target.value as (typeof UNIVERSAL_CATEGORIES)[number])}
          >
            {UNIVERSAL_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Your story" htmlFor="anon-story">
          <textarea
            id="anon-story"
            className={`${inputClass} min-h-36`}
            value={storyText}
            onChange={(e) => setStoryText(e.target.value)}
            required
          />
        </Field>
        {error ? <Banner tone="error">{error}</Banner> : null}
        {note ? <Banner tone="ok">{note}</Banner> : null}
        <button type="submit" className={primaryButton} disabled={pending || Boolean(note)}>
          {pending ? "Sending…" : "Submit story"}
        </button>
      </form>
    </div>
  );
}

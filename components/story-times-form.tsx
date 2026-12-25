"use client";

import { useState, type FormEvent } from "react";
import { PATREON_FREE_PARTICIPATION_NOTE } from "@/lib/community";
import { PATREON_FIRST_DIBS_NOTE, UNIVERSAL_CATEGORIES } from "@/lib/community-options";
import { isHttpUrl } from "@/lib/format";
import { STUDIO_IMAGES, StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

export function StoryTimesForm() {
  const [authorName, setAuthorName] = useState("");
  const [category, setCategory] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Other");
  const [topic, setTopic] = useState("");
  const [context, setContext] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (!topic.trim()) return setError("Add a topic or prompt.");
    if (link.trim() && !isHttpUrl(link)) return setError("Links need to start with http:// or https://.");

    setPending(true);
    try {
      const response = await fetch("/api/story-times", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: authorName.trim() || "Anonymous",
          category,
          topic: topic.trim(),
          context: context.trim() || undefined,
          link: link.trim() || undefined,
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
      setNote(data.message ?? "Story-Time topic submitted.");
      setTopic("");
      setContext("");
      setLink("");
      setAuthorName("");
    } catch {
      setError("Could not submit.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <StudioHeaderShell src={STUDIO_IMAGES.storyTimes}>
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Story Times</h1>
      <p className="mt-2 text-sm text-secondary">
        Send a topic or prompt for Story Time. {PATREON_FIRST_DIBS_NOTE} Talk it over in #qa-and-story-times.
      </p>
      <p className="mt-2 text-sm text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>
      </StudioHeaderShell>

      <form
        onSubmit={onSubmit}
        className="mt-6 space-y-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-6"
      >
        <Field label="Name / Handle" htmlFor="st-name" hint="Optional — defaults to Anonymous">
          <input
            id="st-name"
            className={inputClass}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Anonymous"
          />
        </Field>
        <Field label="Category" htmlFor="st-category">
          <select
            id="st-category"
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
        <Field label="Topic / Prompt" htmlFor="st-topic">
          <textarea
            id="st-topic"
            className={`${inputClass} min-h-28`}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            required
          />
        </Field>
        <Field label="Context / link" htmlFor="st-context" hint="Optional">
          <textarea
            id="st-context"
            className={`${inputClass} min-h-20`}
            value={context}
            onChange={(e) => setContext(e.target.value)}
          />
        </Field>
        <Field label="Link" htmlFor="st-link" hint="Optional">
          <input
            id="st-link"
            className={inputClass}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://"
          />
        </Field>
        {error ? <Banner tone="error">{error}</Banner> : null}
        {note ? <Banner tone="ok">{note}</Banner> : null}
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "Sending…" : "Submit topic"}
        </button>
      </form>
    </div>
  );
}

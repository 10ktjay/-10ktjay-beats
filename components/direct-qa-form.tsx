"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PATREON_FREE_PARTICIPATION_NOTE } from "@/lib/community";
import { PATREON_FIRST_DIBS_NOTE, UNIVERSAL_CATEGORIES } from "@/lib/community-options";
import { isHttpUrl } from "@/lib/format";
import { STUDIO_IMAGES, StudioHeaderShell, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

type QaItem = {
  id: string;
  author_name: string | null;
  topic: string;
  question: string;
  answer: string | null;
  answered_at: string | null;
};

export function DirectQaForm() {
  const [items, setItems] = useState<QaItem[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [topic, setTopic] = useState<(typeof UNIVERSAL_CATEGORIES)[number]>("Other");
  const [question, setQuestion] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void fetch("/api/qa", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { ok?: boolean; questions?: QaItem[] }) => {
        if (data.ok) setItems((data.questions ?? []).filter((item) => item.answer));
      })
      .catch(() => undefined);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (!question.trim()) return setError("Add your question.");
    if (link.trim() && !isHttpUrl(link)) return setError("Links need to start with http:// or https://.");

    setPending(true);
    try {
      const name = authorName.trim();
      const response = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: name || "Anonymous",
          showName: Boolean(name),
          topic,
          question: question.trim(),
          externalLink: link.trim() || undefined,
          rightsCleared: Boolean(link.trim()),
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
      setNote(data.message ?? "Question submitted.");
      setQuestion("");
      setAuthorName("");
      setLink("");
    } catch {
      setError("Could not submit.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <StudioHeaderShell src={STUDIO_IMAGES.qaLive}>
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Q&amp;A</h1>
      <p className="mt-2 text-sm text-secondary">
        Ask anything for the stream. Answered questions land here. {PATREON_FIRST_DIBS_NOTE} Talk it over in
        #qa-and-story-times.
      </p>
      <p className="mt-2 text-sm text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>
      </StudioHeaderShell>

      <form
        onSubmit={onSubmit}
        className="studio-header-card relative mt-6 space-y-4 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-6"
      >
        <StudioPhotoBackdrop src={STUDIO_IMAGES.qaLive} hoverZoom />
        <Field label="Name / Handle" htmlFor="qa-name" hint="Optional — defaults to Anonymous">
          <input
            id="qa-name"
            className={inputClass}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Anonymous"
          />
        </Field>
        <Field label="Category" htmlFor="qa-topic">
          <select
            id="qa-topic"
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
        <Field label="Your question" htmlFor="qa-q">
          <textarea
            id="qa-q"
            className={`${inputClass} min-h-28`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
          />
        </Field>
        <Field label="Social / link" htmlFor="qa-link" hint="Optional">
          <input
            id="qa-link"
            className={inputClass}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://"
          />
        </Field>
        {error ? <Banner tone="error">{error}</Banner> : null}
        {note ? <Banner tone="ok">{note}</Banner> : null}
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "Sending…" : "Submit question"}
        </button>
      </form>

      <div className="mt-10">
        <h2 className="font-display text-2xl font-semibold text-foreground">Answered</h2>
        <div className="mt-4 divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted">No answered questions yet.</p>
          ) : (
            items.map((item) => {
              const open = openId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left"
                    onClick={() => setOpenId(open ? null : item.id)}
                  >
                    <span>
                      <span className="text-[11px] font-semibold tracking-wide text-gold uppercase">{item.topic}</span>
                      <span className="mt-1 block text-sm font-semibold text-foreground">{item.question}</span>
                    </span>
                    <span className="text-gold">{open ? "−" : "+"}</span>
                  </button>
                  {open ? (
                    <div className="px-4 pb-4 text-sm leading-6 text-secondary">
                      <p>{item.answer}</p>
                      <p className="mt-2 text-xs text-muted">
                        {item.author_name || "Anonymous"}
                        {item.answered_at ? ` · answered ${item.answered_at.slice(0, 10)}` : ""}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

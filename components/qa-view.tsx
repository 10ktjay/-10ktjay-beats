"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PATREON_FREE_PARTICIPATION_NOTE } from "@/lib/community";
import { UNIVERSAL_CATEGORIES } from "@/lib/community-options";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

const TOPICS = UNIVERSAL_CATEGORIES;

type QaItem = {
  id: string;
  author_name: string | null;
  topic: string;
  question: string;
  answer: string | null;
  answered_at: string | null;
};

export function QaView() {
  const [items, setItems] = useState<QaItem[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("Other");
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void fetch("/api/qa")
      .then((r) => r.json())
      .then((data: { ok?: boolean; questions?: QaItem[] }) => {
        if (data.ok) setItems(data.questions ?? []);
      })
      .catch(() => undefined);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    setPending(true);
    try {
      const response = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName, topic, question }),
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
      setNote(data.message ?? "Submitted.");
      setQuestion("");
      setAuthorName("");
    } catch {
      setError("Could not submit.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Q&amp;A</h1>
      <p className="mt-2 text-sm text-secondary">
        Ask anything for the stream. Answered questions land here. Anyone can submit. Patreon members get
        first dibs and help pick Q&amp;As. Talk it over in #qa-and-story-times.
      </p>
      <p className="mt-2 text-sm text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-2xl border border-line bg-panel p-4">
        <Field label="Display name / handle (optional)" htmlFor="qa-name">
          <input id="qa-name" className={inputClass} value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
        </Field>
        <Field label="Topic" htmlFor="qa-topic">
          <select id="qa-topic" className={inputClass} value={topic} onChange={(e) => setTopic(e.target.value as (typeof TOPICS)[number])}>
            {TOPICS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Your question" htmlFor="qa-q">
          <textarea
            id="qa-q"
            className={inputClass + " min-h-28"}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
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
        <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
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

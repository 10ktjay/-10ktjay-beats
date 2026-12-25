"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { MOVIE_TV_GENRES, MOVIE_TV_TYPES } from "@/lib/community-options";
import { isHttpUrl } from "@/lib/format";
import { StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type CommentRow = {
  id: string;
  suggestion_id: string;
  author_name: string | null;
  body: string;
  created_at: string;
};

type Suggestion = {
  id: string;
  title: string;
  kind: string;
  genre: string | null;
  author_name: string | null;
  note: string | null;
  link: string | null;
  upvote_count: number;
  created_at: string;
  comments: CommentRow[];
  comment_count: number;
};

type SortId = "newest" | "voted";

const SUGGEST_TYPES = MOVIE_TV_TYPES.filter((item) => item !== "Anime");
const FREE_PARTICIPATION_NOTE =
  "You don't need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out.";

export function MoviesTvSuggestions({ showShareHint = true }: { showShareHint?: boolean }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<(typeof MOVIE_TV_TYPES)[number] | "">("");
  const [genre, setGenre] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [feedError, setFeedError] = useState("");
  const [sort, setSort] = useState<SortId>("newest");
  const [openId, setOpenId] = useState<string | null>(null);
  const [voted, setVoted] = useState<Record<string, boolean>>({});

  const load = useCallback(async (nextSort: SortId) => {
    try {
      const response = await fetch(`/api/movies-tv?sort=${nextSort}`, { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        suggestions?: Suggestion[];
      } | null;
      if (!response.ok || !data?.ok) {
        setSuggestions([]);
        setFeedError(data?.error ?? "Could not load suggestions.");
        return;
      }
      setFeedError("");
      setSuggestions(
        (data.suggestions ?? []).map((item) => ({
          ...item,
          comments: Array.isArray(item.comments) ? item.comments : [],
          comment_count: item.comment_count ?? item.comments?.length ?? 0,
          upvote_count: item.upvote_count ?? 0,
        })),
      );
    } catch {
      setSuggestions([]);
      setFeedError("Could not load suggestions. Check your connection and try again.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/movies-tv?sort=${sort}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          suggestions?: Suggestion[];
        } | null;
        if (cancelled) return;
        if (!response.ok || !data?.ok) {
          setSuggestions([]);
          setFeedError(data?.error ?? "Could not load suggestions.");
          return;
        }
        setFeedError("");
        setSuggestions(
          (data.suggestions ?? []).map((item) => ({
            ...item,
            comments: Array.isArray(item.comments) ? item.comments : [],
            comment_count: item.comment_count ?? item.comments?.length ?? 0,
            upvote_count: item.upvote_count ?? 0,
          })),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setSuggestions([]);
        setFeedError("Could not load suggestions. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [sort]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem("10k-movie-tv-votes");
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === "object") setVoted(parsed);
      } catch {
        /* ignore */
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!title.trim()) return setError("Add a title.");
    if (!kind) return setError("Pick Movie, TV Show, or Other.");
    if (note.trim() && isHttpUrl(note.trim()) === false && /^https?:\/\//i.test(note.trim())) {
      return setError("Links need to start with http:// or https://.");
    }

    setPending(true);
    try {
      const maybeLink = note.trim();
      const response = await fetch("/api/movies-tv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          kind,
          genre: genre || undefined,
          authorName: authorName.trim() || "Anonymous",
          note: maybeLink && isHttpUrl(maybeLink) ? undefined : maybeLink || undefined,
          link: maybeLink && isHttpUrl(maybeLink) ? maybeLink : undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not submit that suggestion.");
        return;
      }
      setSuccess(data.message ?? "Suggestion submitted.");
      setTitle("");
      setKind("");
      setGenre("");
      setAuthorName("");
      setNote("");
      await load(sort);
    } catch {
      setError("Could not reach the suggestion desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  async function upvote(id: string) {
    if (voted[id]) return;
    try {
      const response = await fetch(`/api/movies-tv/${id}/upvote`, { method: "POST" });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        upvote_count?: number;
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setFeedError(data?.error ?? "Could not upvote.");
        return;
      }
      const nextVoted = { ...voted, [id]: true };
      setVoted(nextVoted);
      window.localStorage.setItem("10k-movie-tv-votes", JSON.stringify(nextVoted));
      setSuggestions((rows) =>
        rows.map((row) => (row.id === id ? { ...row, upvote_count: data.upvote_count ?? row.upvote_count + 1 } : row)),
      );
    } catch {
      setFeedError("Could not upvote. Try again.");
    }
  }

  const sorted = useMemo(() => suggestions, [suggestions]);

  return (
    <div className="space-y-6">
      <form
        onSubmit={onSubmit}
        className="studio-header-card relative mx-auto max-w-3xl space-y-4 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-6"
      >
        <StudioPhotoBackdrop src="/images/sections/reactions.jpg" hoverZoom fadeOnScroll />
        <div className="relative z-[1]">
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Movies &amp; TV Shows</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Suggest a title</h2>
          <p className="mt-2 text-sm text-secondary">Anyone can submit. Tory still dips into free submissions sometimes.</p>
          <p className="mt-2 text-sm text-secondary">{FREE_PARTICIPATION_NOTE}</p>
          {showShareHint ? (
            <p className="mt-1 text-xs text-muted">Share this page: /reactions/movies-tv</p>
          ) : null}
        </div>
        <div className="relative z-[1] grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="mtv-title">
            <input id="mtv-title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field label="Type" htmlFor="mtv-kind">
            <select
              id="mtv-kind"
              className={inputClass}
              value={kind}
              onChange={(e) => setKind(e.target.value as (typeof MOVIE_TV_TYPES)[number] | "")}
              required
            >
              <option value="">Pick a type</option>
              {SUGGEST_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Genre" htmlFor="mtv-genre" hint="Optional">
            <select id="mtv-genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">Any genre</option>
              {MOVIE_TV_GENRES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name / Handle" htmlFor="mtv-name" hint="Optional — defaults to Anonymous">
            <input
              id="mtv-name"
              className={inputClass}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Anonymous"
            />
          </Field>
        </div>
        <Field label="Short note / link" htmlFor="mtv-note" hint="Optional">
          <textarea
            id="mtv-note"
            className={`${inputClass} min-h-20`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why this one, or paste a link"
          />
        </Field>
        {error ? <Banner tone="error">{error}</Banner> : null}
        {success ? <Banner tone="ok">{success}</Banner> : null}
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "Sending…" : "Submit Suggestion"}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-foreground">Suggestions</h2>
        <div className="flex gap-2">
          {(
            [
              { id: "newest", label: "Newest" },
              { id: "voted", label: "Most voted" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSort(item.id)}
              className={
                sort === item.id
                  ? "rounded-full border border-gold bg-gold px-3 py-1 text-xs font-semibold text-white"
                  : "rounded-full border border-line px-3 py-1 text-xs font-semibold text-secondary"
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedError ? <Banner tone="error">{feedError}</Banner> : null}

      <ul className="grid gap-3">
        {sorted.length === 0 && !feedError ? (
          <li className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 text-sm text-muted backdrop-blur-xl">
            No suggestions yet. Drop the first title.
          </li>
        ) : null}
        {sorted.map((item) => {
          const open = openId === item.id;
          return (
            <li
              key={item.id}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-[#C81D48] uppercase">
                    {item.kind}
                    {item.genre ? ` · ${item.genre}` : ""}
                  </p>
                  <h3 className="mt-1 font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-1 text-xs text-muted">{item.author_name || "Anonymous"}</p>
                  {item.note ? <p className="mt-2 text-sm text-secondary">{item.note}</p> : null}
                  {item.link ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex text-sm font-semibold text-gold hover:underline"
                    >
                      Open link
                    </a>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void upvote(item.id)}
                  disabled={Boolean(voted[item.id])}
                  className={ghostButton}
                >
                  {voted[item.id] ? "Voted" : "Upvote"} · {item.upvote_count}
                </button>
              </div>
              <button
                type="button"
                className="mt-3 text-xs font-semibold text-secondary hover:text-foreground"
                onClick={() => setOpenId(open ? null : item.id)}
              >
                {item.comment_count} comment{item.comment_count === 1 ? "" : "s"} {open ? "−" : "+"}
              </button>
              {open ? <CommentThread suggestion={item} onPosted={() => void load(sort)} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CommentThread({ suggestion, onPosted }: { suggestion: Suggestion; onPosted: () => void }) {
  const [authorName, setAuthorName] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onPost(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!comment.trim()) return setError("Add a comment.");
    setPending(true);
    try {
      const response = await fetch(`/api/movies-tv/${suggestion.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: authorName.trim() || "Anonymous",
          comment: comment.trim(),
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not post that comment.");
        return;
      }
      setComment("");
      setAuthorName("");
      onPosted();
    } catch {
      setError("Could not post that comment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3 space-y-3 border-t border-white/[0.08] pt-3">
      {suggestion.comments.length === 0 ? <p className="text-xs text-muted">No comments yet.</p> : null}
      <ul className="space-y-2">
        {suggestion.comments.map((row) => (
          <li key={row.id} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
            <p className="text-xs font-semibold text-foreground">{row.author_name || "Anonymous"}</p>
            <p className="mt-1 text-sm text-secondary">{row.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={onPost} className="grid gap-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto]">
        <input
          className={inputClass}
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder="Name / Handle"
          aria-label="Name or handle"
        />
        <input
          className={inputClass}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Comment"
          aria-label="Comment"
        />
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "Posting…" : "Post"}
        </button>
      </form>
      {error ? <Banner tone="error">{error}</Banner> : null}
    </div>
  );
}

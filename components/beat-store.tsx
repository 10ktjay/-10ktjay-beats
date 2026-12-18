"use client";

import { useEffect, useMemo, useState } from "react";
import { BEATS, BPM_RANGES, GENRES, KEYS, MOODS } from "@/lib/catalog";
import { cx } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";
import { playButton, primaryButton } from "@/components/ui";

function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function BeatStore() {
  const { track, playing, playTrack, openLicense } = useStudio();
  const styles = useMemo(() => [...new Set(BEATS.map((beat) => beat.style))], []);
  const [styleIndex, setStyleIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [bpms, setBpms] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStyleIndex((index) => (index + 1) % styles.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [styles.length]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return BEATS.filter((beat) => {
      const haystack = [beat.title, beat.style, beat.genre, beat.mood, beat.key, ...beat.tags]
        .join(" ")
        .toLowerCase();
      if (needle && !haystack.includes(needle)) return false;
      if (genres.length > 0 && !genres.includes(beat.genre)) return false;
      if (moods.length > 0 && !moods.includes(beat.mood)) return false;
      if (keys.length > 0 && !keys.includes(beat.key)) return false;
      if (bpms.length > 0) {
        const match = BPM_RANGES.some(
          (range) => bpms.includes(range.id) && beat.bpm >= range.min && beat.bpm <= range.max,
        );
        if (!match) return false;
      }
      return true;
    });
  }, [query, genres, moods, keys, bpms]);

  const filtersActive = genres.length + moods.length + keys.length + bpms.length > 0 || query.trim().length > 0;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <div className="pointer-events-none absolute -top-24 left-[-4rem] h-72 w-72 rounded-full bg-accent/15 blur-3xl" />
        <div className="pointer-events-none absolute top-10 right-[-3rem] h-56 w-56 rounded-full bg-studio/10 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">10KTJay Beats & Studio</p>
          <h1 className="mt-3 max-w-4xl font-display text-4xl leading-[0.95] font-semibold tracking-tight text-foreground sm:text-6xl">
            Buy <span className="headline-swap text-accent">{styles[styleIndex]}</span> Type Beats
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-white/50 sm:text-base">
            Untagged leases with a written license, a player that stays with you, and a studio next door when the
            record needs a real mix.
          </p>
          <label htmlFor="beat-search" className="mt-8 block text-xs font-semibold tracking-wide text-white/50">
            Search the rack
          </label>
          <input
            id="beat-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles, tags, moods, or keys"
            className="mt-2 w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm outline-none backdrop-blur-xl transition-all duration-200 placeholder:text-white/40 focus:border-accent"
          />
          <div className="mt-5 space-y-3">
            <FilterRow label="Genre" options={GENRES} selected={genres} onToggle={(value) => setGenres((list) => toggleValue(list, value))} />
            <FilterRow label="Mood" options={MOODS} selected={moods} onToggle={(value) => setMoods((list) => toggleValue(list, value))} />
            <FilterRow
              label="BPM range"
              options={BPM_RANGES.map((range) => range.label)}
              selected={BPM_RANGES.filter((range) => bpms.includes(range.id)).map((range) => range.label)}
              onToggle={(label) => {
                const range = BPM_RANGES.find((item) => item.label === label);
                if (!range) return;
                setBpms((list) => toggleValue(list, range.id));
              }}
            />
            <FilterRow label="Key" options={KEYS} selected={keys} onToggle={(value) => setKeys((list) => toggleValue(list, value))} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">
            {results.length} {results.length === 1 ? "beat" : "beats"}
          </h2>
          {filtersActive ? (
            <button
              type="button"
              className="text-sm text-muted transition hover:text-foreground"
              onClick={() => {
                setQuery("");
                setGenres([]);
                setMoods([]);
                setKeys([]);
                setBpms([]);
              }}
            >
              Clear filters
            </button>
          ) : (
            <p className="text-sm text-muted">Multi-select any chip. Matches stay inside every group you pick.</p>
          )}
        </div>

        {results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/15 px-4 py-10 text-center text-sm text-muted">
            No beats match that search. Clear a chip or try another word.
          </p>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            {results.map((beat) => {
              const active = track?.id === beat.id;
              const loved = favorites.includes(beat.id);
              return (
                <li
                  key={beat.id}
                  className={cx(
                    "grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-white/[0.08] px-3 py-3 transition-all duration-200 last:border-b-0 hover:bg-white/[0.03] sm:px-4",
                    active && "bg-white/[0.05]",
                  )}
                >
                  <CoverArt title={beat.title} gradient={beat.gradient} className="h-12 w-12 rounded-lg sm:h-14 sm:w-14" />
                  <button
                    type="button"
                    onClick={() => playTrack(beat)}
                    aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                    className={cx(playButton, "h-9 w-9")}
                  >
                    {active && playing ? <PauseMark /> : <PlayMark />}
                  </button>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{beat.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {beat.bpm} BPM · {beat.key} · {beat.tags.join(" · ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={loved ? `Unfavorite ${beat.title}` : `Favorite ${beat.title}`}
                    aria-pressed={loved}
                    onClick={() => setFavorites((list) => toggleValue(list, beat.id))}
                    className={cx(
                      "grid h-9 w-9 place-items-center rounded-full border transition-all duration-200 active:scale-[0.98]",
                      loved
                        ? "border-studio/50 bg-studio/15 text-studio"
                        : "border-white/[0.08] bg-white/[0.03] text-white/40 hover:text-studio-hover",
                    )}
                  >
                    <HeartMark filled={loved} />
                  </button>
                  <button type="button" className={cx(primaryButton, "px-3 py-2")} onClick={() => openLicense(beat)}>
                    Buy
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function FilterRow({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-white/40 uppercase">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const pressed = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => onToggle(option)}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-200 active:scale-[0.98]",
                pressed
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_16px_rgba(212,175,55,0.2)]"
                  : "border-white/[0.08] bg-black/30 text-white/50 hover:border-white/25 hover:text-foreground",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function PlayMark() {
  return (
    <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function PauseMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M7 5h3.2v14H7zm6.8 0H17v14h-3.2z" />
    </svg>
  );
}

function HeartMark({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 7.4a3.8 3.8 0 0 1 7 3.4C19 15.6 12 20 12 20z"
      />
    </svg>
  );
}

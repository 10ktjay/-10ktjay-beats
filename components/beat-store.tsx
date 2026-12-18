"use client";

import { useEffect, useMemo, useState } from "react";
import { BEATS, BPM_RANGES, GENRES, KEYS, LICENSES, MOODS } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";
import { playButton, primaryButton } from "@/components/ui";

function toggleValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const BASIC_PRICE = LICENSES.find((item) => item.id === "basic")?.price ?? 29.99;

export function BeatStore() {
  const { track, playing, playTrack, openLicense, catalogQuery, setCatalogQuery } = useStudio();
  const styles = useMemo(() => [...new Set(BEATS.map((beat) => beat.style))], []);
  const [styleIndex, setStyleIndex] = useState(0);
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
    const needle = catalogQuery.trim().toLowerCase();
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
  }, [catalogQuery, genres, moods, keys, bpms]);

  const filtersActive = genres.length + moods.length + keys.length + bpms.length > 0 || catalogQuery.trim().length > 0;

  return (
    <div>
      <section className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-7xl flex-col justify-center px-4 py-6" style={{ minHeight: 140, maxHeight: 160 }}>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Buy <span className="headline-swap text-gold">{styles[styleIndex]}</span> Type Beats
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-secondary">
            Untagged leases, instant previews, and a studio desk when the record needs a real mix.
          </p>
          <label htmlFor="mobile-beat-search" className="mt-3 block text-xs font-semibold text-muted md:hidden">
            Search
          </label>
          <input
            id="mobile-beat-search"
            value={catalogQuery}
            onChange={(event) => setCatalogQuery(event.target.value)}
            placeholder="Search beats, tags, keys…"
            className="mt-1 h-9 w-full rounded-md border border-line bg-[#161616] px-3 text-sm outline-none placeholder:text-muted focus:border-gold md:hidden"
          />
        </div>
      </section>

      <div className="border-b border-line bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3">
          <FilterSelect
            label="Genre"
            options={GENRES}
            selected={genres}
            onToggle={(value) => setGenres((list) => toggleValue(list, value))}
          />
          <FilterSelect
            label="Mood"
            options={MOODS}
            selected={moods}
            onToggle={(value) => setMoods((list) => toggleValue(list, value))}
          />
          <FilterSelect
            label="BPM"
            options={BPM_RANGES.map((range) => range.label)}
            selected={BPM_RANGES.filter((range) => bpms.includes(range.id)).map((range) => range.label)}
            onToggle={(label) => {
              const range = BPM_RANGES.find((item) => item.label === label);
              if (!range) return;
              setBpms((list) => toggleValue(list, range.id));
            }}
          />
          <FilterSelect
            label="Key"
            options={KEYS}
            selected={keys}
            onToggle={(value) => setKeys((list) => toggleValue(list, value))}
          />
          {filtersActive ? (
            <button
              type="button"
              className="ml-auto text-xs font-semibold text-secondary transition hover:text-foreground"
              onClick={() => {
                setCatalogQuery("");
                setGenres([]);
                setMoods([]);
                setKeys([]);
                setBpms([]);
              }}
            >
              Clear
            </button>
          ) : (
            <p className="ml-auto hidden text-xs text-muted sm:block">{results.length} beats</p>
          )}
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 py-4">
        {results.length === 0 ? (
          <p className="border border-line bg-panel px-4 py-8 text-center text-sm text-muted">
            No beats match that search. Clear a filter or try another word.
          </p>
        ) : (
          <div className="overflow-x-auto border border-line bg-panel">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="border-b border-line-soft text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-3 py-2 font-semibold w-[72px]">Play</th>
                  <th className="px-3 py-2 font-semibold">Title</th>
                  <th className="hidden px-3 py-2 font-semibold sm:table-cell">Time</th>
                  <th className="hidden px-3 py-2 font-semibold md:table-cell">BPM</th>
                  <th className="hidden px-3 py-2 font-semibold md:table-cell">Key</th>
                  <th className="hidden px-3 py-2 font-semibold lg:table-cell">Tags</th>
                  <th className="px-3 py-2 font-semibold text-right">Price</th>
                </tr>
              </thead>
              <tbody>
                {results.map((beat) => {
                  const active = track?.id === beat.id;
                  const loved = favorites.includes(beat.id);
                  return (
                    <tr
                      key={beat.id}
                      className={cx(
                        "border-b border-line-soft transition last:border-b-0 hover:bg-row-hover",
                        active && "bg-row-hover",
                      )}
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <CoverArt title={beat.title} gradient={beat.gradient} className="h-11 w-11 rounded-md" />
                          <button
                            type="button"
                            onClick={() => playTrack(beat)}
                            aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                            className={cx(playButton, "h-8 w-8 shrink-0")}
                          >
                            {active && playing ? <PauseMark /> : <PlayMark />}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{beat.title}</p>
                            <p className="truncate text-xs text-muted sm:hidden">
                              {beat.bpm} BPM · {beat.key}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={loved ? `Unfavorite ${beat.title}` : `Favorite ${beat.title}`}
                            aria-pressed={loved}
                            onClick={() => setFavorites((list) => toggleValue(list, beat.id))}
                            className={cx(
                              "shrink-0 transition",
                              loved ? "text-studio" : "text-muted hover:text-studio",
                            )}
                          >
                            <HeartMark filled={loved} />
                          </button>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2 tabular-nums text-secondary sm:table-cell">0:12</td>
                      <td className="hidden px-3 py-2 tabular-nums text-secondary md:table-cell">{beat.bpm}</td>
                      <td className="hidden px-3 py-2 text-secondary md:table-cell">{beat.key}</td>
                      <td className="hidden px-3 py-2 lg:table-cell">
                        <div className="flex gap-1">
                          {beat.tags.slice(0, 2).map((tag) => (
                            <span key={tag} className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-sm font-semibold text-gold">{money(BASIC_PRICE)}</span>
                          <button type="button" className={cx(primaryButton, "h-8 px-3")} onClick={() => openLicense(beat)}>
                            Buy
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function FilterSelect({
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
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md border border-line bg-panel px-3 py-1.5 text-xs font-semibold text-secondary hover:bg-panel-hover [&::-webkit-details-marker]:hidden">
        {label}
        {selected.length > 0 ? <span className="text-gold">({selected.length})</span> : null}
      </summary>
      <div className="absolute z-20 mt-1 min-w-[10rem] border border-line bg-panel p-2">
        {options.map((option) => {
          const pressed = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => onToggle(option)}
              className={cx(
                "block w-full rounded-md px-2 py-1.5 text-left text-xs transition",
                pressed ? "bg-gold text-ink" : "text-secondary hover:bg-panel-hover hover:text-foreground",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </details>
  );
}

function PlayMark() {
  return (
    <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5" aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function PauseMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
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

import type { Beat, BeatSection } from "@/lib/types";
import { PREVIEW_CLIP_SECONDS, resolvePreviewWindow } from "@/lib/previewClip";

function clampWithin(sec: number, min: number, max: number) {
  if (!Number.isFinite(sec)) return min;
  return Math.min(Math.max(min, sec), Math.max(min, max));
}

function metaSec(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Read intro/hook/verse markers from upload metadata or API payloads. */
export function sectionSecsFromMeta(meta: Record<string, unknown> | null | undefined): {
  introSec: number | null;
  hookSec: number | null;
  verseSec: number | null;
} {
  if (!meta) return { introSec: null, hookSec: null, verseSec: null };
  return {
    introSec: metaSec(meta.intro_sec ?? meta.introSec),
    hookSec: metaSec(meta.hook_sec ?? meta.hookSec),
    verseSec: metaSec(meta.verse_sec ?? meta.verseSec),
  };
}

/**
 * Per-beat Intro / Hook / Verse starts.
 * Uses API markers when present; otherwise window-relative fallbacks ~0 / ~18% / ~38%.
 * Storefront unpaid previews (`clip` default true) keep markers inside the 45s window.
 */
export function resolveBeatSections(
  beat: Pick<
    Beat,
    | "introSec"
    | "hookSec"
    | "verseSec"
    | "previewStartSec"
    | "previewWindowMode"
    | "durationSec"
  > | null | undefined,
  duration: number,
  options?: { clip?: boolean },
): BeatSection[] {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const useClip = options?.clip !== false;
  const window = useClip
    ? resolvePreviewWindow(
        {
          previewMode: beat?.previewWindowMode,
          previewStartSec: beat?.previewStartSec,
          durationSec: beat?.durationSec,
        },
        d,
      )
    : {
        start: 0,
        end: d > 0 ? d : PREVIEW_CLIP_SECONDS,
        duration: d,
      };

  const rangeStart = window.start;
  const rangeEnd = window.end;
  const rangeLen = Math.max(0.5, rangeEnd - rangeStart);

  const introRaw =
    beat?.introSec != null && Number.isFinite(beat.introSec) ? beat.introSec : rangeStart;
  const hookRaw =
    beat?.hookSec != null && Number.isFinite(beat.hookSec)
      ? beat.hookSec
      : rangeStart + rangeLen * 0.18;
  const verseRaw =
    beat?.verseSec != null && Number.isFinite(beat.verseSec)
      ? beat.verseSec
      : rangeStart + rangeLen * 0.38;

  const maxMark = Math.max(rangeStart, rangeEnd - 1);
  const intro = clampWithin(introRaw, rangeStart, maxMark);
  const hook = clampWithin(hookRaw, rangeStart, maxMark);
  const verse = clampWithin(verseRaw, rangeStart, maxMark);

  return [
    { id: "intro", label: "Intro", start: intro, end: Math.max(hook, intro + 0.5) },
    { id: "hook", label: "Hook", start: hook, end: Math.max(verse, hook + 0.5) },
    { id: "verse", label: "Verse", start: verse, end: rangeEnd },
  ];
}

export function sectionForTime(sections: BeatSection[], time: number): BeatSection {
  return sections.find((section) => time >= section.start && time < section.end) ?? sections[0];
}

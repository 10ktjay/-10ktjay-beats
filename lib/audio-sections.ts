import type { Beat, BeatSection } from "@/lib/types";

function clampSeek(sec: number, duration: number) {
  if (!Number.isFinite(sec) || sec < 0) return 0;
  if (!Number.isFinite(duration) || duration <= 0) return sec;
  return Math.min(sec, Math.max(0, duration - 1));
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
 * Uses API markers when present; otherwise duration fallbacks 0 / ~18% / ~38%,
 * clamped to duration - 1.
 */
export function resolveBeatSections(
  beat: Pick<Beat, "introSec" | "hookSec" | "verseSec"> | null | undefined,
  duration: number,
): BeatSection[] {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const introRaw = beat?.introSec != null && Number.isFinite(beat.introSec) ? beat.introSec : 0;
  const hookRaw =
    beat?.hookSec != null && Number.isFinite(beat.hookSec)
      ? beat.hookSec
      : d > 0
        ? d * 0.18
        : 3.5;
  const verseRaw =
    beat?.verseSec != null && Number.isFinite(beat.verseSec)
      ? beat.verseSec
      : d > 0
        ? d * 0.38
        : 8;

  const intro = clampSeek(introRaw, d);
  const hook = clampSeek(hookRaw, d);
  const verse = clampSeek(verseRaw, d);
  const end = d > 0 ? d : Math.max(verse, hook, intro) + 1;

  return [
    { id: "intro", label: "Intro", start: intro, end: Math.max(hook, intro + 0.5) },
    { id: "hook", label: "Hook", start: hook, end: Math.max(verse, hook + 0.5) },
    { id: "verse", label: "Verse", start: verse, end },
  ];
}

export function sectionForTime(sections: BeatSection[], time: number): BeatSection {
  return sections.find((section) => time >= section.start && time < section.end) ?? sections[0];
}

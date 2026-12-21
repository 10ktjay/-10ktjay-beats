/** Storefront / dock title: `Track Title (140 BPM · Am)` or with genre. */
export function formatTrackLabel(input: {
  title: string;
  bpm?: number | null;
  key?: string | null;
  genre?: string | null;
}) {
  const title = (input.title || "Untitled").trim() || "Untitled";
  const parts: string[] = [];
  const bpm = Number(input.bpm);
  if (Number.isFinite(bpm) && bpm > 0) parts.push(`${Math.round(bpm)} BPM`);
  const key = (input.key || "").trim();
  if (key && key !== "—") parts.push(key);
  const genre = (input.genre || "").trim();
  if (genre && genre.toLowerCase() !== "pack") parts.push(genre);
  if (!parts.length) return title;
  return `${title} (${parts.join(" · ")})`;
}

export const AUDIO_EVENT = "10k-audio";

export type AudioSource = "store" | "ab";

export function claimAudio(source: AudioSource) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AudioSource>(AUDIO_EVENT, { detail: source }));
}

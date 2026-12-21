"use client";

import { useEffect, useState } from "react";
import { useStudio } from "@/components/studio-provider";
import { WaveformScrubber } from "@/components/waveform-scrubber";

/** Compact waveform for beat / vault cards — only interactive while this track is active. */
export function BeatCardScrubber({
  trackId,
  src,
  className,
}: {
  trackId: string;
  src?: string | null;
  className?: string;
}) {
  const { track, seek, audioRef } = useStudio();
  const active = track?.id === trackId;
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (!active) {
      setTime(0);
      setDuration(0);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const sync = () => {
      setTime(audio.currentTime || 0);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("loadedmetadata", sync);
    audio.addEventListener("seeked", sync);
    sync();
    return () => {
      audio.removeEventListener("timeupdate", sync);
      audio.removeEventListener("loadedmetadata", sync);
      audio.removeEventListener("seeked", sync);
    };
  }, [active, audioRef, trackId]);

  if (!src) return null;

  return (
    <WaveformScrubber
      trackId={trackId}
      src={src}
      time={active ? time : 0}
      duration={active ? duration : 0}
      onSeek={(next) => {
        if (!active) return;
        seek(next);
      }}
      compact
      className={className}
      bars={48}
    />
  );
}

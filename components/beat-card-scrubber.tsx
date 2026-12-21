"use client";

import { useEffect, useState } from "react";
import { useStudio } from "@/components/studio-provider";
import { WaveformScrubber } from "@/components/waveform-scrubber";
import { cx } from "@/lib/format";

/**
 * Compact accent/glass waveform for /beats catalog rows.
 * Mounts only while this track is the active playing track.
 */
export function BeatCardScrubber({
  trackId,
  src,
  className,
}: {
  trackId: string;
  src?: string | null;
  className?: string;
}) {
  const { track, playing, seek, audioRef } = useStudio();
  const isPlaying = playing && track?.id === trackId;
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (!isPlaying) {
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
  }, [isPlaying, audioRef, trackId]);

  if (!isPlaying || !src) return null;

  return (
    <WaveformScrubber
      trackId={trackId}
      src={src}
      time={time}
      duration={duration}
      onSeek={seek}
      compact
      bars={48}
      className={cx(
        "rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-1 backdrop-blur-md",
        className,
      )}
    />
  );
}

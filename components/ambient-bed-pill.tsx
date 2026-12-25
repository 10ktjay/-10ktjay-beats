"use client";

import { cx } from "@/lib/format";
import { useAmbientBed } from "@/components/ambient-bed-provider";

type AmbientBedPillProps = {
  className?: string;
  /** Compact chrome placement — header or footer. */
  placement?: "nav" | "footer";
};

export function AmbientBedPill({ className, placement = "nav" }: AmbientBedPillProps) {
  const { enabled, autoMuted, toggleEnabled, volumeLabel, canManage } = useAmbientBed();
  const active = enabled && !autoMuted;
  if (!canManage) return null;

  return (
    <button
      type="button"
      onClick={toggleEnabled}
      aria-pressed={enabled}
      title={
        enabled
          ? autoMuted
            ? "Jazz Blues bed muted while other audio plays"
            : `Jazz Blues bed on · ${volumeLabel}`
          : "Turn on background Jazz Blues bed"
      }
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase transition",
        active
          ? "border-[#E11D2E]/55 bg-[#E11D2E]/12 text-[#F8FAFC]"
          : enabled
            ? "border-white/20 bg-white/[0.04] text-[#A1A1AA]"
            : "border-white/12 bg-black/30 text-[#71717A] hover:border-[#E11D2E]/35 hover:text-[#D4D4D8]",
        placement === "footer" && "px-3 py-1.5 text-[11px] tracking-[0.1em]",
        className,
      )}
    >
      <span
        className={cx("h-1.5 w-1.5 rounded-full", active ? "bg-[#E11D2E]" : "bg-white/25")}
        aria-hidden="true"
      />
      <span>{enabled ? (autoMuted ? "Jazz · muted" : "Jazz Blues") : "Jazz Blues"}</span>
    </button>
  );
}

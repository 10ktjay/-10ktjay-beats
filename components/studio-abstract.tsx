import { cx } from "@/lib/format";

/**
 * Face-free Liquid Glass studio backdrop: red radials, mesh, equalizer bars.
 * Used on / hero and /book showcase — portrait stays on Contact only.
 */
export function StudioAbstract({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const waveId = compact ? "studio-wave-grad-card" : "studio-wave-grad-hero";

  return (
    <div
      className={cx(
        "studio-abstract pointer-events-none absolute inset-0",
        compact && "overflow-hidden",
        className,
      )}
      aria-hidden="true"
    >
      <div className="studio-abstract-mesh absolute inset-0" />
      <div className="studio-abstract-glow studio-abstract-glow-a absolute" />
      <div className="studio-abstract-glow studio-abstract-glow-b absolute" />
      <div
        className={cx(
          "studio-abstract-eq absolute inset-x-0 flex items-end justify-center gap-[0.3rem] px-4",
          compact ? "bottom-[18%] h-[28%]" : "bottom-[12%] h-[36%]",
        )}
      >
        {Array.from({ length: compact ? 14 : 22 }, (_, index) => (
          <span
            key={index}
            className="studio-abstract-bar"
            style={{
              height: `${22 + ((index * 41) % 70)}%`,
              animationDelay: `${(index % 8) * 0.14}s`,
            }}
          />
        ))}
      </div>
      <svg
        className="studio-abstract-wave absolute inset-x-[8%] bottom-[8%] h-16 w-[84%] opacity-40 sm:h-20"
        viewBox="0 0 800 80"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 40 C 40 10, 80 70, 120 40 S 200 10, 240 40 S 320 70, 360 40 S 440 10, 480 40 S 560 70, 600 40 S 680 10, 720 40 S 760 55, 800 40"
          stroke={`url(#${waveId})`}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
        <defs>
          <linearGradient id={waveId} x1="0" y1="0" x2="800" y2="0">
            <stop stopColor="#E11D2E" stopOpacity="0.15" />
            <stop offset="0.5" stopColor="#E11D2E" stopOpacity="0.85" />
            <stop offset="1" stopColor="#E11D2E" stopOpacity="0.15" />
          </linearGradient>
        </defs>
      </svg>
      {/* Soft edge fades — bottom eases into page canvas so hero→services has no hard step */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0D0D0D]/40 via-transparent to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0D0D0D]/75 via-transparent to-[#0D0D0D]/55" />
      {!compact ? (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-b from-transparent via-[#0D0D0D]/45 to-[var(--background)]"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}

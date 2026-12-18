import { cx } from "@/lib/format";

export function CoverArt({
  title,
  gradient,
  className,
}: {
  title: string;
  gradient: string;
  className?: string;
}) {
  let seed = 0;
  for (let index = 0; index < title.length; index += 1) {
    seed = (seed + title.charCodeAt(index) * (index + 3)) % 19;
  }
  const amp = 7 + (seed % 8);

  return (
    <div
      className={cx("relative overflow-hidden bg-surface", className)}
      style={{ backgroundImage: gradient }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full">
        <path
          d={`M-4 ${42 + amp / 3} C 12 ${28 - amp}, 28 ${52 + amp}, 44 40 S 68 ${24 + amp}, 86 42`}
          fill="none"
          stroke="white"
          strokeOpacity="0.9"
          strokeWidth="2"
        />
        <path
          d={`M-4 ${58} C 16 ${58 - amp}, 34 ${58 + amp / 2}, 52 56 S 70 ${50 - amp / 2}, 86 58`}
          fill="none"
          stroke="white"
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
}

"use client";

import { cx } from "@/lib/format";
import type { PreviewMode } from "@/lib/types";

export function PreviewModeToggle({
  mode,
  onChange,
  className,
}: {
  mode: PreviewMode;
  onChange: (mode: PreviewMode) => void;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "inline-flex rounded-full border border-white/12 bg-black/40 p-0.5 text-[10px] font-semibold",
        className,
      )}
      role="group"
      aria-label="Preview mode"
    >
      <button
        type="button"
        onClick={() => onChange("full")}
        className={cx(
          "rounded-full px-2.5 py-1 transition",
          mode === "full" ? "bg-[#E11D2E] text-white" : "text-secondary hover:text-foreground",
        )}
      >
        Full Mix
      </button>
      <button
        type="button"
        onClick={() => onChange("layers")}
        className={cx(
          "rounded-full px-2.5 py-1 transition",
          mode === "layers" ? "bg-[#E11D2E] text-white" : "text-secondary hover:text-foreground",
        )}
      >
        Isolated Layers
      </button>
    </div>
  );
}

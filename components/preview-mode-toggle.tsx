"use client";

import { LayoutGroup, motion } from "framer-motion";
import { useId } from "react";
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
  const groupId = useId();

  return (
    <LayoutGroup id={groupId}>
      <div
        className={cx(
          "inline-flex rounded-full border border-white/12 bg-black/40 p-0.5 text-[10px] font-semibold",
          className,
        )}
        role="group"
        aria-label="Preview mode"
      >
        {(
          [
            { id: "full" as const, label: "Full Mix" },
            { id: "layers" as const, label: "Isolated Layers" },
          ] as const
        ).map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={cx(
                "relative rounded-full px-2.5 py-1 transition",
                active ? "text-white" : "text-secondary hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId={`${groupId}-preview-pill`}
                  className="absolute inset-0 rounded-full bg-[#E11D2E]"
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                />
              ) : null}
              <span className="relative z-[1]">{item.label}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

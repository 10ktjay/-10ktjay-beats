"use client";

import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cx } from "@/lib/format";

/**
 * Hairline glass panel with a subtle pointer-following red spotlight (desktop).
 * Glint layer is pointer-events: none — never wraps audio/cart/TV controls.
 * Disabled under prefers-reduced-motion, coarse pointers, and when `interactive` is false.
 */
export function GlassGlint({
  children,
  className,
  interactive = true,
  style,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactive) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    if (window.matchMedia("(hover: none)").matches) return;

    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    node.style.setProperty("--glint-x", `${x.toFixed(2)}%`);
    node.style.setProperty("--glint-y", `${y.toFixed(2)}%`);
    node.dataset.glintActive = "1";
  }

  function onPointerLeave() {
    const node = ref.current;
    if (!node) return;
    node.style.setProperty("--glint-x", "50%");
    node.style.setProperty("--glint-y", "0%");
    delete node.dataset.glintActive;
  }

  return (
    <div
      ref={ref}
      className={cx("glass-glint glass-hairline", className)}
      style={style}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <span className="glass-glint-layer" aria-hidden="true" />
      {children}
    </div>
  );
}

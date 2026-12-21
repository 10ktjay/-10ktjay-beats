"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { cx } from "@/lib/format";

/**
 * Lazy studio/gear showcase for /book.
 * Mobile + prefers-reduced-motion: static portrait fallback (no tilt / glint track).
 */
export function StudioShowcase() {
  const rootRef = useRef<HTMLElement | null>(null);
  const [interactive, setInteractive] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (narrow || reduce) return;
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setInteractive(true);
    };
    const useIdle = typeof window.requestIdleCallback === "function";
    const handle = useIdle
      ? window.requestIdleCallback(enable, { timeout: 1200 })
      : window.setTimeout(enable, 400);
    return () => {
      cancelled = true;
      if (useIdle) window.cancelIdleCallback(handle as number);
      else window.clearTimeout(handle as number);
    };
  }, []);

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (!interactive) return;
    const node = rootRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    node.style.setProperty("--glint-x", `${(((nx + 1) / 2) * 100).toFixed(2)}%`);
    node.style.setProperty("--glint-y", `${(((ny + 1) / 2) * 100).toFixed(2)}%`);
    setTilt({ x: nx * 3.5, y: ny * -2.5 });
  }

  function onPointerLeave() {
    const node = rootRef.current;
    if (node) {
      node.style.setProperty("--glint-x", "50%");
      node.style.setProperty("--glint-y", "0%");
    }
    setTilt({ x: 0, y: 0 });
  }

  return (
    <aside
      ref={rootRef}
      className={cx(
        "glass-glint glass-hairline editorial-card relative overflow-hidden rounded-2xl",
        interactive && "studio-showcase-live",
      )}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerLeave={interactive ? onPointerLeave : undefined}
    >
      <span className="glass-glint-layer" aria-hidden="true" />
      <div
        className="relative aspect-[16/10] w-full sm:aspect-[5/3]"
        style={
          interactive
            ? {
                transform: `perspective(900px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`,
                transition: "transform 140ms ease-out",
                willChange: "transform",
              }
            : undefined
        }
      >
        <Image
          src="/images/owner-portrait.jpg"
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, 420px"
          className="object-cover object-center opacity-90"
          priority={false}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0D] via-[#0D0D0D]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          <p className="micro-label">Remote studio</p>
          <p className="mt-1 font-display text-lg font-bold tracking-[-0.02em] text-white">
            Mix desk · stems · clip edits
          </p>
          <p className="mt-1 max-w-sm text-xs leading-5 text-[#CBD5E1]">
            {interactive
              ? "Hover for a light desk tilt — bookings stay flat-rate and remote."
              : "Flat-rate remote mix, master, and short-form clip delivery."}
          </p>
        </div>
      </div>
    </aside>
  );
}

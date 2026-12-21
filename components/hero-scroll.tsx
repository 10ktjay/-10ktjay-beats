"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/lib/format";

/**
 * Lightweight scroll-linked hero layer: sets --hero-y / --hero-opacity for GPU transforms.
 * No-op when prefers-reduced-motion is set.
 */
export function HeroScroll({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      const y = Math.min(Math.max(window.scrollY, 0), 320);
      node.style.setProperty("--hero-y", `${(y * 0.22).toFixed(1)}px`);
      node.style.setProperty("--hero-opacity", `${Math.max(0.35, 1 - y / 420).toFixed(3)}`);
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section ref={ref} className={cx("hero-scroll", className)}>
      {children}
    </section>
  );
}

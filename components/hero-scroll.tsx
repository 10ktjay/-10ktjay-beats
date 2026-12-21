"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { StudioAbstract } from "@/components/studio-abstract";
import { cx } from "@/lib/format";

/**
 * Scroll-linked hero: abstract studio BG scales/fades into copy.
 * Sets --hero-y, --hero-scale, --hero-opacity. Disabled under prefers-reduced-motion.
 * No face photography — portrait lives on Contact only.
 */
export function HeroScroll({
  children,
  className,
  showStudio = true,
}: {
  children: ReactNode;
  className?: string;
  showStudio?: boolean;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) {
      node.style.setProperty("--hero-y", "0px");
      node.style.setProperty("--hero-scale", "1");
      node.style.setProperty("--hero-opacity", "1");
      return;
    }

    let ticking = false;
    const update = () => {
      ticking = false;
      const y = Math.min(Math.max(window.scrollY, 0), 380);
      const t = y / 380;
      node.style.setProperty("--hero-y", `${(y * 0.26).toFixed(1)}px`);
      node.style.setProperty("--hero-scale", `${(1.07 - t * 0.09).toFixed(4)}`);
      node.style.setProperty("--hero-opacity", `${Math.max(0.32, 1 - t * 0.78).toFixed(3)}`);
      node.style.setProperty("--hero-copy-y", `${(y * 0.06).toFixed(1)}px`);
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
      {showStudio ? (
        <div className="hero-studio absolute inset-0" aria-hidden="true">
          <StudioAbstract />
        </div>
      ) : null}
      {children}
    </section>
  );
}

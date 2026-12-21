"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/lib/format";

/**
 * Scroll-linked hero: studio background scales/fades into copy.
 * Sets --hero-y, --hero-scale, --hero-opacity. Disabled under prefers-reduced-motion.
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
      /* GPU-friendly CSS vars only — no layout thrash */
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
        <div className="hero-studio pointer-events-none absolute inset-0" aria-hidden="true">
          <Image
            src="/images/owner-portrait.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-[center_22%] opacity-[0.34] sm:object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050507]/55 via-[#0D0D0D]/72 to-[#050507]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0D0D0D]/85 via-transparent to-[#0D0D0D]/55" />
        </div>
      ) : null}
      {children}
    </section>
  );
}

"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef, type ReactNode } from "react";
import { StudioAbstract } from "@/components/studio-abstract";
import { cx } from "@/lib/format";

/**
 * Scroll-linked hero: abstract studio BG scales/fades into copy.
 * Parallax + scale apply to imagery only — never to copy or CTAs.
 * Disabled under prefers-reduced-motion.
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
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();

  const rawY = useTransform(scrollY, [0, 380], [0, 98]);
  const rawScale = useTransform(scrollY, [0, 380], [1.07, 0.98]);
  const rawOpacity = useTransform(scrollY, [0, 380], [1, 0.32]);

  const y = useSpring(rawY, { stiffness: 90, damping: 26, restDelta: 0.01 });
  const scale = useSpring(rawScale, { stiffness: 90, damping: 26, restDelta: 0.001 });
  const opacity = useSpring(rawOpacity, { stiffness: 90, damping: 26, restDelta: 0.001 });

  return (
    <section ref={ref} className={cx("hero-scroll", className)}>
      {showStudio ? (
        <motion.div
          className="hero-studio absolute"
          aria-hidden="true"
          style={reduce ? undefined : { y, scale, opacity }}
        >
          <div className="hero-ambient-glow" aria-hidden="true" />
          <StudioAbstract />
        </motion.div>
      ) : null}
      {children}
    </section>
  );
}

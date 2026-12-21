"use client";

import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";

/** Thin 2px crimson scroll progress — GPU `scaleX` via spring. */
export function ScrollProgress() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 28,
    restDelta: 0.001,
  });

  if (reduce) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="scroll-progress pointer-events-none fixed top-0 right-0 left-0 z-[120] h-[2px] origin-left bg-[#E11D2E]"
      style={{ scaleX }}
    />
  );
}

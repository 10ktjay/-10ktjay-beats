"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";
import { revealHidden, revealTransition, revealVisible } from "@/lib/motion";

/** One-shot viewport reveal. No-op under prefers-reduced-motion. */
export function Reveal({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={cx("will-change-transform", className)}
      initial={revealHidden}
      whileInView={revealVisible}
      viewport={{ once: true, amount: 0.12, margin: "0px 0px -8% 0px" }}
      transition={revealTransition(delayMs)}
    >
      {children}
    </motion.div>
  );
}

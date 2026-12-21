"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/** Site-wide motion defaults — honors OS `prefers-reduced-motion`. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 380, damping: 34 }}>
      {children}
    </MotionConfig>
  );
}

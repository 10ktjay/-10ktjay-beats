"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

type Props = {
  children: ReactNode;
  className?: string;
  as?: "button" | "a" | "span";
  href?: string;
} & Omit<HTMLMotionProps<"button">, "children" | "className">;

/**
 * Crimson CTA with light sheen sweep + `whileTap` scale 0.98.
 * Use on primary actions; never wrap audio/cart/TV control chrome.
 */
export function CtaSheen({
  children,
  className,
  as = "button",
  href,
  type = "button",
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const classes = cx("cta-sheen", className);

  if (as === "a" && href) {
    return (
      <motion.a
        href={href}
        className={classes}
        whileTap={reduce ? undefined : { scale: 0.98 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
      >
        <span className="cta-sheen-label">{children}</span>
      </motion.a>
    );
  }

  if (as === "span") {
    return (
      <motion.span
        className={classes}
        whileTap={reduce ? undefined : { scale: 0.98 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
      >
        <span className="cta-sheen-label">{children}</span>
      </motion.span>
    );
  }

  return (
    <motion.button
      type={type}
      className={classes}
      whileTap={reduce ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 500, damping: 32 }}
      {...rest}
    >
      <span className="cta-sheen-label">{children}</span>
    </motion.button>
  );
}

/*
From Uiverse.io by Yaseen549 - https://uiverse.io/Yaseen549/chilly-dragon-64
MIT License, Copyright (c) Yaseen549 (Yaseen)
*/

import type { ReactNode } from "react";
import { cx } from "@/lib/format";
import "./obsidian-neumorphic-card.css";

/** Instant AI Master dropzone shell only — scoped so it never collides with `.card`. */
export function ObsidianNeumorphicCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cx("uiverse-obsidian-card", className)}>{children}</div>;
}

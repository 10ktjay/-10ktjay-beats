"use client";

import type { ReactNode } from "react";

export type OccSubTabItem = {
  id: string;
  label: string;
  shortLabel?: string;
  /** e.g. "2/10" for selection counts */
  badge?: string;
};

type OccSubTabBarProps = {
  items: OccSubTabItem[];
  value: string;
  onChange: (id: string) => void;
  "aria-label"?: string;
  /** denser pills for nested category rows */
  size?: "md" | "sm";
  /** Unique id prefix so category sub-tabs and panel inner tabs can share ids like "legal". */
  idPrefix?: string;
};

/**
 * Horizontal OCC sub-tab / pill strip — Liquid Glass + crimson accent.
 * Keeps chrome consistent across Pricing, Beats, Media, Homepage, FAQ, Ops, Legal, Newsletter.
 */
export function OccSubTabBar({
  items,
  value,
  onChange,
  "aria-label": ariaLabel = "Sub sections",
  size = "md",
  idPrefix = "occ-sub",
}: OccSubTabBarProps) {
  const pad = size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="-mx-0.5 flex flex-wrap gap-1.5 sm:flex-nowrap sm:overflow-x-auto sm:pb-0.5 [scrollbar-width:thin]"
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            id={`${idPrefix}-${item.id}`}
            onClick={() => onChange(item.id)}
            title={item.label}
            className={
              active
                ? `shrink-0 rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] ${pad} font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]`
                : `shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] ${pad} font-semibold whitespace-nowrap text-secondary transition hover:border-white/[0.12] hover:bg-white/[0.055] hover:text-white`
            }
          >
            <span className="sm:hidden">{item.shortLabel ?? item.label}</span>
            <span className="hidden sm:inline">{item.label}</span>
            {item.badge != null && item.badge !== "" ? (
              <span
                className={
                  active
                    ? "ms-1.5 inline-block rounded-full bg-black/25 px-1.5 py-px text-[10px] font-semibold tracking-wide text-white/90"
                    : "ms-1.5 inline-block rounded-full border border-white/10 bg-white/5 px-1.5 py-px text-[10px] font-semibold tracking-wide text-[#94A3B8]"
                }
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
      <span className="hidden w-2 shrink-0 sm:block" aria-hidden="true" />
    </div>
  );
}

/** Keep all panels mounted; hide inactive so unsaved edits survive sub-tab switches. */
export function OccSubPanel({
  when,
  active,
  children,
  className = "",
  idPrefix = "occ-sub",
}: {
  when: string;
  active: string;
  children: ReactNode;
  className?: string;
  idPrefix?: string;
}) {
  const shown = when === active;
  return (
    <div
      role="tabpanel"
      id={`occ-panel-${when}`}
      aria-labelledby={`${idPrefix}-${when}`}
      hidden={!shown}
      className={shown ? className : undefined}
    >
      {children}
    </div>
  );
}

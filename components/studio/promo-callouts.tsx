"use client";

import { useState } from "react";
import type { PromoCallout } from "@/lib/studio/config";
import { useStudioConfig } from "@/components/studio/use-studio-config";

const live = (c: PromoCallout) => c.enabled && Boolean(c.title || c.text);

export function AnnouncementBanner() {
  const { announcement } = useStudioConfig();
  const [closed, setClosed] = useState(false);
  if (!live(announcement) || closed) return null;
  return (
    <div role="region" aria-label="Announcement" className="relative z-40 flex items-center justify-center gap-3 bg-gradient-to-r from-[#7A0C26] via-[#C81D48] to-[#7A0C26] px-10 py-2 text-center text-xs text-white sm:text-sm">
      <p>
        {announcement.title ? <strong className="mr-1.5">{announcement.title}</strong> : null}
        {announcement.text}
        {announcement.href ? (
          <a href={announcement.href} className="ml-2 font-semibold underline underline-offset-2">
            {announcement.ctaLabel || "Learn more"}
          </a>
        ) : null}
      </p>
      <button type="button" aria-label="Dismiss announcement" onClick={() => setClosed(true)} className="absolute right-2 grid h-7 w-7 place-items-center rounded-full hover:bg-white/15">
        ×
      </button>
    </div>
  );
}

export function HeroPromoCallout({ callout, className = "" }: { callout?: PromoCallout; className?: string }) {
  const config = useStudioConfig();
  const c = callout ?? config.heroCallout;
  if (!live(c)) return null;
  return (
    <div className={`relative inline-flex max-w-xl flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-[#E11D2E]/50 bg-[#E11D2E]/15 px-4 py-2.5 text-left text-sm text-white backdrop-blur-md ${className}`}>
      <span>
        {c.title ? <strong className="mr-1.5">{c.title}</strong> : null}
        {c.text}
      </span>
      {c.href ? (
        <a href={c.href} className="font-semibold whitespace-nowrap text-[#FF8FA3] underline underline-offset-4">
          {c.ctaLabel || "Learn more"} →
        </a>
      ) : null}
    </div>
  );
}

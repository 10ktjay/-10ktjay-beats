"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ContactSection } from "@/components/contact-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { BrandLogo } from "@/components/brand-logo";
import { AnnouncementBanner } from "@/components/studio/promo-callouts";

const CONTRAST_PREFIXES = [
  "/reactions",
  "/react",
  "/vault",
  "/merch",
  "/members",
  "/community",
  "/contact",
  "/account",
  "/bookings",
  "/admin",
] as const;

function usesContrastTreatment(pathname: string) {
  if (pathname === "/") return true;
  return CONTRAST_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const newsletterOnly = pathname === "/newsletter";
  const contrastPage = usesContrastTreatment(pathname);

  if (newsletterOnly) {
    return (
      <div className="relative z-10 flex min-h-full min-w-0 max-w-[100%] flex-col">
        <header className="border-b border-white/[0.08] bg-[#07070b]/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-4">
            <BrandLogo variant="compact" href="/" className="w-[7.5rem]" priority />
            <Link href="/" className="text-sm text-[#94A3B8] transition hover:text-white">
              Back to homepage
            </Link>
          </div>
        </header>
        <main id="content" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-white/[0.08] px-4 py-6 text-center">
          <Link href="/" className="text-sm text-[#94A3B8] transition hover:text-white">
            Back to homepage
          </Link>
        </footer>
      </div>
    );
  }

  return (
    <div className="relative z-10 flex min-h-full min-w-0 max-w-[100%] flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      {pathname.startsWith("/admin") ? null : <AnnouncementBanner />}
      <SiteHeader />
      <main id="content" className={contrastPage ? "site-contrast-page flex-1" : "flex-1"}>
        {children}
      </main>
      <ContactSection />
      <SiteFooter />
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/catalog";
import { cx } from "@/lib/format";
import { useStudio } from "@/components/studio-provider";

export function SiteHeader() {
  const pathname = usePathname();
  const { items, setCartOpen, cartOpen } = useStudio();

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-background/80 backdrop-blur-xl shadow-[inset_0_-1px_0_rgba(255,255,255,0.04)]">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-ink shadow-[0_0_18px_rgba(212,175,55,0.25)]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path
                d="M3 14c2-5 3-5 5 0s3 5 5 0 3-5 5 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block font-display text-lg leading-none font-semibold tracking-tight">
              10KTJay <span className="text-accent">Beats</span>
            </span>
            <span className="mt-1 hidden text-[11px] tracking-[0.16em] text-muted uppercase sm:block">
              Beats & Studio
            </span>
          </span>
        </Link>

        <nav className="hidden flex-1 items-center justify-center gap-1 md:flex" aria-label="Primary">
          {NAV.map((item) => (
            <NavLink key={item.href} href={item.href} pathname={pathname} label={item.label} />
          ))}
        </nav>

        <button
          type="button"
          className="ml-auto inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm font-semibold transition-all duration-200 hover:border-accent/70 active:scale-[0.98]"
          aria-expanded={cartOpen}
          aria-controls="cart-title"
          onClick={() => setCartOpen(true)}
        >
          Cart
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-ink">
            {items.length}
          </span>
        </button>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-3 md:hidden" aria-label="Primary">
        {NAV.map((item) => (
          <NavLink key={item.href} href={item.href} pathname={pathname} label={item.label} />
        ))}
      </nav>
    </header>
  );
}

function NavLink({ href, pathname, label }: { href: string; pathname: string; label: string }) {
  const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "shrink-0 rounded-full px-3 py-1.5 text-sm transition-all duration-200 active:scale-[0.98]",
        active ? "bg-accent text-ink" : "text-white/50 hover:bg-white/[0.04] hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
}

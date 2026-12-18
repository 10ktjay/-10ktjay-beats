"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NAV } from "@/lib/catalog";
import { cx } from "@/lib/format";
import { useStudio } from "@/components/studio-provider";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, setCartOpen, cartOpen, catalogQuery, setCatalogQuery } = useStudio();

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-background">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-4 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <Image
            src="/brand/10ktjay-logo.jpg"
            alt="10KTJay"
            width={72}
            height={90}
            priority
            className="h-9 w-9 rounded-md object-cover object-[50%_18%] border border-line"
          />
          <span className="font-display text-lg font-bold tracking-tight text-foreground">10KTJAY</span>
        </Link>

        <div className="mx-auto hidden min-w-0 flex-1 max-w-md md:block">
          <label htmlFor="global-beat-search" className="sr-only">
            Search beats
          </label>
          <input
            id="global-beat-search"
            value={catalogQuery}
            onChange={(event) => {
              setCatalogQuery(event.target.value);
              if (pathname !== "/") router.push("/");
            }}
            placeholder="Search beats, tags, keys…"
            className="h-9 w-full rounded-md border border-line bg-[#161616] px-3 text-sm text-foreground outline-none placeholder:text-muted focus:border-gold"
          />
        </div>

        <nav className="ml-auto flex items-center gap-1 sm:gap-2" aria-label="Primary">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "rounded-md px-2.5 py-1.5 text-sm transition",
                  active ? "text-foreground" : "text-secondary hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            className="relative ml-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-panel text-foreground transition hover:bg-panel-hover"
            aria-expanded={cartOpen}
            aria-controls="cart-title"
            aria-label={`Cart, ${items.length} items`}
            onClick={() => setCartOpen(true)}
          >
            <CartIcon />
            <span className="absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-ink">
              {items.length}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7 4h-2l-1 2h2l2.4 9.2a1.5 1.5 0 0 0 1.5 1.1h7.2a1.5 1.5 0 0 0 1.4-1l2-6.3H8.1L7.6 6.6A1.5 1.5 0 0 0 6.1 5.5H5"
      />
      <circle cx="10" cy="20" r="1.4" fill="currentColor" />
      <circle cx="17" cy="20" r="1.4" fill="currentColor" />
    </svg>
  );
}

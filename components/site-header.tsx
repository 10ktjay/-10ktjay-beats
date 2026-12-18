"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BRAND_SHORT, NAV } from "@/lib/catalog";
import { cx } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { useStudio } from "@/components/studio-provider";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, setCartOpen, cartOpen, catalogQuery, setCatalogQuery } = useStudio();
  const { user, openAuth, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link
          href="/"
          className="shrink-0 font-display text-sm font-bold tracking-[0.18em] text-foreground uppercase sm:text-[15px]"
        >
          {BRAND_SHORT}
        </Link>

        <nav className="mx-auto hidden items-center gap-5 md:flex" aria-label="Primary">
          {NAV.map((item) => {
            const href = item.href;
            const pathOnly = href.split("#")[0] || "/";
            const active =
              pathOnly === "/"
                ? pathname === "/"
                : pathname === pathOnly || pathname.startsWith(`${pathOnly}/`);
            return (
              <Link
                key={item.label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "inline-flex items-center gap-1.5 text-sm transition",
                  active ? "text-foreground" : "text-secondary hover:text-foreground",
                )}
              >
                {item.label}
                {"vaultDot" in item && item.vaultDot ? <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" /> : null}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {searchOpen ? (
            <input
              autoFocus
              value={catalogQuery}
              onChange={(event) => {
                setCatalogQuery(event.target.value);
                if (pathname !== "/") router.push("/");
              }}
              onBlur={() => {
                if (!catalogQuery) setSearchOpen(false);
              }}
              placeholder="Search beats…"
              className="h-9 w-40 rounded-full border border-line bg-[#161616] px-3 text-sm outline-none focus:border-gold sm:w-52"
              aria-label="Search beats"
            />
          ) : (
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-full text-secondary transition hover:bg-panel hover:text-foreground"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
            >
              <SearchIcon />
            </button>
          )}

          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-panel text-sm font-semibold text-foreground"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                {user.initial}
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-panel py-1 shadow-xl"
                >
                  <MenuLink href="/studio" onClick={() => setMenuOpen(false)}>
                    Your studio
                  </MenuLink>
                  <MenuLink href="/studio?tab=orders" onClick={() => setMenuOpen(false)}>
                    Order history
                  </MenuLink>
                  <MenuLink href="/studio?tab=submissions" onClick={() => setMenuOpen(false)}>
                    My submissions
                  </MenuLink>
                  <MenuLink href="/studio?tab=history" onClick={() => setMenuOpen(false)}>
                    Activity history
                  </MenuLink>
                  <MenuLink href="/account" onClick={() => setMenuOpen(false)}>
                    Account details
                  </MenuLink>
                  <MenuLink href="/#contact" onClick={() => setMenuOpen(false)}>
                    Help with a beat/mix
                  </MenuLink>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-4 py-2.5 text-left text-sm text-secondary transition hover:bg-panel-hover hover:text-foreground"
                    onClick={() => {
                      setMenuOpen(false);
                      void signOut();
                    }}
                  >
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuth("signin")}
              className="inline-flex h-9 items-center rounded-full border border-line bg-panel px-3 text-sm font-semibold text-foreground transition hover:bg-panel-hover"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-panel text-foreground transition hover:bg-panel-hover"
            aria-expanded={cartOpen}
            aria-controls="cart-title"
            aria-label={`Cart, ${items.length} items`}
            onClick={() => setCartOpen(true)}
          >
            <CartIcon />
            <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-ink">
              {items.length}
            </span>
          </button>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-t border-line px-4 py-2 md:hidden" aria-label="Primary">
        {NAV.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="shrink-0 rounded-full px-3 py-1.5 text-sm text-secondary hover:text-foreground"
          >
            {item.label}
            {"vaultDot" in item && item.vaultDot ? <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-gold align-middle" /> : null}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function MenuLink({ href, onClick, children }: { href: string; onClick: () => void; children: string }) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="block px-4 py-2.5 text-sm text-secondary transition hover:bg-panel-hover hover:text-foreground"
    >
      {children}
    </Link>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm6.5-1.5L21 21"
      />
    </svg>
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

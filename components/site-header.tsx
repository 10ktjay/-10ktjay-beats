"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BRAND_SHORT, NAV } from "@/lib/catalog";
import { hasAnyAdminAccess } from "@/lib/auth/permissions";
import { cx } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { useStudio } from "@/components/studio-provider";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, setCartOpen, cartOpen, catalogQuery, setCatalogQuery } = useStudio();
  const { user, openAuth, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setNavOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen && !navOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (accountOpen && !accountRef.current?.contains(target)) setAccountOpen(false);
      if (navOpen && !navRef.current?.contains(target)) setNavOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [accountOpen, navOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-white/15 bg-[#0d0d11]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-14 min-w-0 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <div className="relative shrink-0 md:hidden" ref={navRef}>
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-foreground transition hover:border-gold/40 hover:bg-white/[0.07] active:scale-[0.98]"
            aria-expanded={navOpen}
            aria-label={navOpen ? "Close menu" : "Open menu"}
            onClick={() => setNavOpen((open) => !open)}
          >
            <HamburgerIcon open={navOpen} />
          </button>
          {navOpen ? (
            <div
              role="navigation"
              aria-label="Primary"
              className="glass-panel absolute top-full left-0 z-40 mt-2 w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl py-1"
            >
              {NAV.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setNavOpen(false)}
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-secondary transition hover:bg-panel-hover hover:text-foreground"
                >
                  {item.label}
                  {"vaultDot" in item && item.vaultDot ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                  ) : null}
                </Link>
              ))}
              {!user ? (
                <>
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    className="block w-full px-4 py-2.5 text-left text-sm font-semibold text-gold transition hover:bg-panel-hover"
                    onClick={() => {
                      setNavOpen(false);
                      openAuth("signin");
                    }}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    className="block w-full px-4 py-2.5 text-left text-sm text-secondary transition hover:bg-panel-hover hover:text-foreground"
                    onClick={() => {
                      setNavOpen(false);
                      openAuth("signup");
                    }}
                  >
                    Create account
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <Link
          href="/"
          className="min-w-0 shrink truncate font-display text-sm font-bold tracking-[0.14em] text-foreground uppercase sm:tracking-[0.18em] sm:text-[15px]"
        >
          {BRAND_SHORT}
        </Link>

        <nav className="mx-auto hidden min-w-0 items-center gap-4 lg:gap-5 md:flex" aria-label="Primary">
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
                  "inline-flex items-center gap-1.5 whitespace-nowrap text-sm transition",
                  active ? "text-foreground" : "text-secondary hover:text-foreground",
                )}
              >
                {item.label}
                {"vaultDot" in item && item.vaultDot ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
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
              className="h-9 w-[7.5rem] rounded-full border border-line bg-[#161616] px-3 text-sm outline-none focus:border-gold sm:w-44 md:w-52"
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
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-panel text-sm font-semibold text-foreground"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                aria-label={`${user.displayName} account menu`}
                onClick={() => setAccountOpen((open) => !open)}
              >
                {user.initial}
              </button>
              {accountOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-panel py-1 shadow-xl"
                >
                  <div className="border-b border-line px-4 py-2.5">
                    <p className="truncate text-sm font-semibold text-foreground">{user.displayName}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                  <MenuLink href="/account" onClick={() => setAccountOpen(false)}>
                    Profile
                  </MenuLink>
                  <MenuLink href="/studio?tab=orders" onClick={() => setAccountOpen(false)}>
                    Orders / Split Sheets
                  </MenuLink>
                  <MenuLink href="/studio?tab=library" onClick={() => setAccountOpen(false)}>
                    Downloads
                  </MenuLink>
                  <MenuLink href="/members" onClick={() => setAccountOpen(false)}>
                    Membership
                  </MenuLink>
                  <MenuLink href="/account" onClick={() => setAccountOpen(false)}>
                    Settings
                  </MenuLink>
                  {hasAnyAdminAccess({ email: user.email, permissions: user.permissions }) ? (
                    <MenuLink href="/admin" onClick={() => setAccountOpen(false)}>
                      Admin
                    </MenuLink>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-4 py-2.5 text-left text-sm text-secondary transition hover:bg-panel-hover hover:text-foreground"
                    onClick={() => {
                      setAccountOpen(false);
                      void signOut();
                    }}
                  >
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => openAuth("signin")}
                className="inline-flex h-9 items-center rounded-full border border-line bg-panel px-3 text-sm font-semibold text-foreground transition hover:bg-panel-hover"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuth("signup")}
                className="btn-crimson hidden h-9 items-center rounded-full px-3 text-sm font-semibold md:inline-flex"
              >
                Create account
              </button>
            </div>
          )}

          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-foreground transition hover:border-gold/40 hover:bg-white/[0.07] active:scale-[0.98]"
            aria-expanded={cartOpen}
            aria-controls="cart-title"
            aria-label={`Cart, ${items.length} items`}
            onClick={() => setCartOpen(true)}
          >
            <CartIcon />
            <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-white shadow-[0_0_12px_rgba(225,29,72,0.45)]">
              {items.length}
            </span>
          </button>
        </div>
      </div>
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

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      {open ? (
        <path fill="currentColor" d="M6.2 5.8 12 11.6l5.8-5.8 1.4 1.4L13.4 13l5.8 5.8-1.4 1.4L12 14.4l-5.8 5.8-1.4-1.4L10.6 13 4.8 7.2z" />
      ) : (
        <path fill="currentColor" d="M4 7h16v2H4zm0 4h16v2H4zm0 4h16v2H4z" />
      )}
    </svg>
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

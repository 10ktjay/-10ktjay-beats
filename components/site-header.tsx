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

  useEffect(() => {
    setNavOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [accountOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [navOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-14 min-w-0 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          className="grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-white/[0.04] text-foreground transition hover:border-[#C81D48]/40 hover:bg-white/[0.07] active:scale-[0.98] md:hidden"
          aria-expanded={navOpen}
          aria-label={navOpen ? "Close menu" : "Open menu"}
          onClick={() => setNavOpen((open) => !open)}
        >
          <HamburgerIcon open={navOpen} />
        </button>

        <Link
          href="/"
          className="min-w-0 shrink truncate font-display text-sm font-bold tracking-[0.14em] text-white uppercase sm:tracking-[0.18em] sm:text-[15px]"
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
                  active ? "text-white" : "text-secondary hover:text-white",
                )}
              >
                {item.label}
                {"vaultDot" in item && item.vaultDot ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C81D48]" aria-hidden="true" />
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
              className="h-9 w-[7.5rem] rounded-full border border-white/12 bg-[#0f0f13] px-3 text-sm outline-none focus:border-[#C81D48] sm:w-44 md:w-52"
              aria-label="Search beats"
            />
          ) : (
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-full text-secondary transition hover:bg-panel hover:text-white"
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
                className="grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-[#0f0f13] text-sm font-semibold text-white"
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
                  className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/95 py-1 shadow-xl backdrop-blur-xl"
                >
                  <div className="border-b border-white/10 px-4 py-2.5">
                    <p className="truncate text-sm font-semibold text-white">{user.displayName}</p>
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
                    className="block w-full px-4 py-2.5 text-left text-sm text-secondary transition hover:bg-white/[0.04] hover:text-white"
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
                className="inline-flex h-9 items-center rounded-full border border-white/12 bg-transparent px-3 text-sm font-semibold text-white transition hover:border-[#C81D48]/40"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => openAuth("signup")}
                className="hidden h-9 items-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] px-3 text-sm font-semibold text-white shadow-[0_0_18px_rgba(158,16,50,0.4)] md:inline-flex"
              >
                Sign up
              </button>
            </div>
          )}

          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-white/[0.04] text-white transition hover:border-[#C81D48]/40 hover:bg-white/[0.07] active:scale-[0.98]"
            aria-expanded={cartOpen}
            aria-controls="cart-title"
            aria-label={`Cart, ${items.length} items`}
            onClick={() => setCartOpen(true)}
          >
            <CartIcon />
            <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#C81D48] px-1 text-[10px] font-bold text-white shadow-[0_0_12px_rgba(158,16,50,0.45)]">
              {items.length}
            </span>
          </button>
        </div>
      </div>

      {navOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mobile menu">
          <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Close menu" onClick={() => setNavOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-full max-w-full flex-col border-r border-white/12 bg-[#0f0f13] p-5 shadow-2xl sm:max-w-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-sm font-bold tracking-[0.16em] text-white uppercase">{BRAND_SHORT}</p>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full border border-white/12 text-secondary hover:text-white"
                aria-label="Close menu"
                onClick={() => setNavOpen(false)}
              >
                ×
              </button>
            </div>
            <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Mobile primary">
              {NAV.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setNavOpen(false)}
                  className="flex items-center justify-between rounded-xl px-3 py-3.5 text-lg font-semibold text-white transition hover:bg-white/[0.04]"
                >
                  <span>{item.label}</span>
                  {"vaultDot" in item && item.vaultDot ? (
                    <span className="h-2 w-2 rounded-full bg-[#C81D48]" aria-hidden="true" />
                  ) : null}
                </Link>
              ))}
            </nav>
            {!user ? (
              <div className="mt-auto space-y-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-sm font-semibold text-white backdrop-blur-xl"
                  onClick={() => {
                    setNavOpen(false);
                    openAuth("signin");
                  }}
                >
                  Log in
                </button>
                <button
                  type="button"
                  className="inline-flex h-12 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] text-sm font-semibold text-white shadow-[0_0_24px_rgba(158,16,50,0.45)]"
                  onClick={() => {
                    setNavOpen(false);
                    openAuth("signup");
                  }}
                >
                  Sign up
                </button>
              </div>
            ) : (
              <div className="mt-auto border-t border-white/10 pt-5">
                <Link
                  href="/account"
                  onClick={() => setNavOpen(false)}
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/15 text-sm font-semibold text-white"
                >
                  Account
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}

function MenuLink({ href, onClick, children }: { href: string; onClick: () => void; children: string }) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="block px-4 py-2.5 text-sm text-secondary transition hover:bg-white/[0.04] hover:text-white"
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

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NAV } from "@/lib/catalog";
import { PATREON_URL } from "@/lib/community";
import { hasAnyAdminAccess } from "@/lib/auth/permissions";
import { cx } from "@/lib/format";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { useStudio } from "@/components/studio-provider";
import { AmbientBedPill } from "@/components/ambient-bed-pill";
import { TipJarButton } from "@/components/tip-jar";

const iconBtn =
  "grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#F8FAFC] transition hover:bg-white/[0.08] active:scale-95";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, setCartOpen, cartOpen, catalogQuery, setCatalogQuery } = useStudio();
  const { user, openAuth, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navVisible, setNavVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const onResize = () => setNarrow(window.innerWidth < 420);
    onScroll();
    onResize();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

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

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeNav();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  useEffect(() => {
    if (navOpen) {
      setNavVisible(true);
      return;
    }
    if (!navVisible) return;
    const timer = window.setTimeout(() => setNavVisible(false), 220);
    return () => window.clearTimeout(timer);
  }, [navOpen, navVisible]);

  function closeNav() {
    setNavOpen(false);
  }

  function openNav() {
    setNavVisible(true);
    requestAnimationFrame(() => setNavOpen(true));
  }

  const drawer =
    navVisible && mounted
      ? createPortal(
          <div
            className={cx(
              "fixed inset-0 z-[60] md:hidden transition-opacity duration-200",
              navOpen ? "opacity-100" : "pointer-events-none opacity-0",
            )}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/55 backdrop-blur-sm"
              aria-label="Close menu"
              onClick={closeNav}
            />
            <div
              className={cx(
                "panel-modal absolute inset-y-0 right-0 flex w-full max-w-[min(100%,20rem)] flex-col border-l shadow-[0_0_48px_rgba(0,0,0,0.55)] transition-transform duration-200 ease-out",
                navOpen ? "translate-x-0" : "translate-x-full",
              )}
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#4A0516]/20 via-transparent to-transparent" aria-hidden="true" />
              <div className="relative flex h-12 items-center justify-between gap-3 px-4">
                <BrandLogo
                  variant="compact"
                  href="/"
                  className="w-[8.5rem]"
                  imgClassName="max-h-10 object-contain object-left"
                  priority
                />
                <button type="button" className={iconBtn} aria-label="Close menu" onClick={closeNav}>
                  <CloseIcon />
                </button>
              </div>
              <nav className="relative flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2" aria-label="Mobile primary">
                {NAV.map((item) => {
                  const href = item.href;
                  const pathOnly = href.split("#")[0] || "/";
                  const active =
                    pathOnly === "/"
                      ? pathname === "/"
                      : pathOnly === "/react"
                        ? pathname === "/react" ||
                          pathname.startsWith("/react/") ||
                          pathname === "/reactions" ||
                          pathname.startsWith("/reactions/")
                        : pathname === pathOnly || pathname.startsWith(`${pathOnly}/`);
                  return (
                    <Link
                      key={item.label}
                      href={href}
                      onClick={closeNav}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "nav-link relative flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-[15px] font-medium",
                        active
                          ? "nav-link-active bg-[#E11D2E]/12 text-[#F8FAFC] shadow-[inset_3px_0_0_0_#E11D2E]"
                          : "text-[#E5E7EB] hover:bg-white/[0.05] hover:text-[#F8FAFC]",
                      )}
                    >
                      <span className={cx(active && "nav-link-label")}>{item.label}</span>
                      {"pulse" in item && item.pulse ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E11D2E]" aria-hidden="true" />
                      ) : null}
                    </Link>
                  );
                })}
                <div className="px-3 py-2 sm:hidden">
                  <AmbientBedPill placement="nav" className="w-full justify-center" />
                </div>
                <a
                  href={PATREON_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={closeNav}
                  className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                >
                  Join Patreon Free
                </a>
                <TipJarButton
                  source="nav"
                  className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-medium text-[#E11D2E] transition hover:bg-white/[0.05]"
                  onOpen={closeNav}
                />
                {user ? (
                  <>
                    <Link
                      href="/studio?tab=library"
                      onClick={closeNav}
                      className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                    >
                      Favorites
                    </Link>
                    <Link
                      href="/studio?tab=orders"
                      onClick={closeNav}
                      className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                    >
                      Purchased / Orders
                    </Link>
                    <Link
                      href="/account?view=settings"
                      onClick={closeNav}
                      className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                    >
                      Account Settings
                    </Link>
                    {hasAnyAdminAccess({ email: user.email, permissions: user.permissions }) ? (
                      <Link
                        href="/admin"
                        onClick={closeNav}
                        className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                      >
                        Admin
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-left text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                      onClick={() => {
                        closeNav();
                        void signOut();
                      }}
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <Link
                    href="/account"
                    onClick={closeNav}
                    className="flex min-h-11 w-full items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#E5E7EB] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
                  >
                    Account
                  </Link>
                )}
              </nav>
              {!user ? (
                <div className="relative mt-auto space-y-2 border-t border-white/[0.08] px-4 py-4">
                  <button
                    type="button"
                    className="inline-flex h-10 w-full items-center justify-center rounded-full text-sm font-semibold text-[#F8FAFC] transition hover:bg-white/[0.08]"
                    onClick={() => {
                      closeNav();
                      openAuth("signin");
                    }}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-10 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] text-sm font-semibold text-white"
                    onClick={() => {
                      closeNav();
                      openAuth("signup");
                    }}
                  >
                    Sign up
                  </button>
                </div>
              ) : null}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <header
        className={cx(
          "sticky top-0 z-50 border-b border-white/[0.08] backdrop-blur-2xl transition-[background-color] duration-300",
          scrolled ? "bg-[#07070b]/72" : "bg-[#07070b]/55",
        )}
      >
        <div className="mx-auto flex h-12 max-w-7xl items-center gap-1 px-3 md:h-14 md:gap-2 md:px-4">
          <BrandLogo
            variant="compact"
            href="/"
            className={cx("w-[7.25rem] md:w-[9.5rem]", narrow && "w-[6.25rem]")}
            imgClassName="max-h-9 object-contain object-left md:max-h-11"
            priority
          />

          <nav className="mx-auto hidden min-w-0 items-center gap-5 md:flex" aria-label="Primary">
            {NAV.map((item) => {
              const href = item.href;
              const pathOnly = href.split("#")[0] || "/";
              const active =
                pathOnly === "/"
                  ? pathname === "/"
                  : pathOnly === "/react"
                    ? pathname === "/react" ||
                      pathname.startsWith("/react/") ||
                      pathname === "/reactions" ||
                      pathname.startsWith("/reactions/")
                    : pathname === pathOnly || pathname.startsWith(`${pathOnly}/`);
              return (
                <Link
                  key={item.label}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "nav-link relative inline-flex items-center gap-1.5 whitespace-nowrap pb-0.5 text-[13px] font-medium",
                    active ? "nav-link-active text-[#F8FAFC]" : "text-[#CBD5E1] hover:text-[#F8FAFC]",
                  )}
                >
                  <span className={cx(active && "nav-link-label")}>{item.label}</span>
                  {"pulse" in item && item.pulse ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E11D2E]" aria-hidden="true" />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
            <AmbientBedPill
              placement="nav"
              className="hidden h-8 sm:inline-flex"
            />
            <a
              href={PATREON_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center rounded-full border border-white/12 px-3 text-[11px] font-semibold text-[#F8FAFC] transition hover:border-[#C81D48]/40 sm:inline-flex"
            >
              Patreon Free
            </a>
            <TipJarButton
              source="nav"
              className="hidden h-8 items-center rounded-full border border-[#E11D2E]/45 px-3 text-[11px] font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/10 sm:inline-flex"
            />
            {searchOpen ? (
              <input
                autoFocus
                value={catalogQuery}
                onChange={(event) => {
                  setCatalogQuery(event.target.value);
                  if (pathname !== "/beats") router.push("/beats");
                }}
                onBlur={() => {
                  if (!catalogQuery) setSearchOpen(false);
                }}
                placeholder="Search…"
                className="input-control h-8 w-[7.5rem] rounded-full border border-white/[0.1] bg-white/[0.06] px-3 text-base text-[#F8FAFC] outline-none backdrop-blur-xl placeholder:text-[#94A3B8] focus:border-[#C81D48]/50 sm:w-44 sm:text-sm md:w-52"
                aria-label="Search beats"
              />
            ) : (
              <button type="button" className={iconBtn} aria-label="Search" onClick={() => setSearchOpen(true)}>
                <SearchIcon />
              </button>
            )}

            <button
              type="button"
              className={cx(iconBtn, "relative")}
              aria-expanded={cartOpen}
              aria-controls="cart-title"
              aria-label={`Cart, ${items.length} items`}
              onClick={() => setCartOpen(true)}
            >
              <CartIcon />
              {items.length > 0 ? (
                <span className="absolute top-1 right-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-[#C81D48] px-0.5 text-[9px] font-bold leading-none text-white">
                  {items.length > 9 ? "9+" : items.length}
                </span>
              ) : (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#C81D48]/80" aria-hidden="true" />
              )}
            </button>

            {user ? (
              <div className="relative hidden md:block" ref={accountRef}>
                <button
                  type="button"
                  className={cx(iconBtn, "text-[12px] font-semibold")}
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                  aria-label={`${user.displayName} account menu`}
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    user.initial
                  )}
                </button>
                {accountOpen ? (
                  <div
                    role="menu"
                    className="panel-modal absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl py-1 shadow-xl"
                  >
                    <div className="border-b border-white/[0.08] px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[#F8FAFC]">{user.displayName}</p>
                        <span className="shrink-0 rounded-full bg-[#E11D2E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase">
                          {user.tier === "vip" ? "VIP" : user.tier === "insider" ? "Insider" : "Free"}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#94A3B8]">{user.email}</p>
                    </div>
                    <MenuLink href="/studio?tab=library" onClick={() => setAccountOpen(false)}>
                      Favorites
                    </MenuLink>
                    <MenuLink href="/studio?tab=orders" onClick={() => setAccountOpen(false)}>
                      Purchased
                    </MenuLink>
                    <MenuLink href="/studio?tab=orders" onClick={() => setAccountOpen(false)}>
                      My Orders
                    </MenuLink>
                    <MenuLink href="/account?view=settings" onClick={() => setAccountOpen(false)}>
                      Account Settings
                    </MenuLink>
                    {hasAnyAdminAccess({ email: user.email, permissions: user.permissions }) ? (
                      <MenuLink href="/admin" onClick={() => setAccountOpen(false)}>
                        Admin
                      </MenuLink>
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-4 py-2.5 text-left text-sm text-[#CBD5E1] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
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
              <div className="hidden items-center gap-1 md:flex">
                <button
                  type="button"
                  onClick={() => openAuth("signin")}
                  className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-[#F8FAFC] transition hover:bg-white/[0.08]"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("signup")}
                  className="inline-flex h-8 items-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#C81D48] px-3 text-[13px] font-semibold text-white"
                >
                  Sign up
                </button>
              </div>
            )}

            <button
              type="button"
              className={cx(iconBtn, "md:hidden")}
              aria-expanded={navOpen}
              aria-label={navOpen ? "Close menu" : "Open menu"}
              onClick={() => (navOpen ? closeNav() : openNav())}
            >
              <MenuEqualsIcon open={navOpen} />
            </button>
          </div>
        </div>
      </header>
      {drawer}
    </>
  );
}

function MenuLink({ href, onClick, children }: { href: string; onClick: () => void; children: string }) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="block px-4 py-2.5 text-sm text-[#CBD5E1] transition hover:bg-white/[0.05] hover:text-[#F8FAFC]"
    >
      {children}
    </Link>
  );
}

function MenuEqualsIcon({ open }: { open: boolean }) {
  if (open) return <CloseIcon />;
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M5 8h14v1.6H5zm0 6.4h14V16H5z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.2 5.8 12 11.6l5.8-5.8 1.4 1.4L13.4 13l5.8 5.8-1.4 1.4L12 14.4l-5.8 5.8-1.4-1.4L10.6 13 4.8 7.2z"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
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

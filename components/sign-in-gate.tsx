"use client";

import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { ghostButton, primaryButton } from "@/components/ui";

export function SignInGate({
  children,
  title = "Sign in to access your profile & settings",
  description = "Orders, downloads, split sheets, membership, and account settings stay private until you authenticate.",
}: {
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  const { user, loading, passwordRecovery, openAuth } = useAuth();

  // Recovery is handled by AccountView — never bounce into Members Only mid-reset.
  if (passwordRecovery) {
    return null;
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-muted">
        Checking your session…
      </div>
    );
  }

  if (!user) {
    return (
      <section className="mx-auto w-[calc(100%-2rem)] max-w-md px-0 py-12 sm:py-16">
        <div className="glass-panel rounded-2xl border-gold/40 p-6 text-center shadow-[0_0_40px_rgba(225,29,72,0.12)] sm:p-8">
          <BrandLogo
            variant="compact"
            href="/"
            className="mx-auto mb-6 w-[9.5rem]"
            imgClassName="object-contain"
            priority
          />
          <p className="text-xs font-semibold tracking-[0.18em] text-gold uppercase">Members only</p>
          <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-6 text-secondary">{description}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" className={primaryButton} onClick={() => openAuth("signin")}>
              Sign in
            </button>
            <button type="button" className={ghostButton} onClick={() => openAuth("signup")}>
              Create account
            </button>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}

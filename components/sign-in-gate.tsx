"use client";

import type { ReactNode } from "react";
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
  const { user, loading, openAuth } = useAuth();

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
        <div className="rounded-2xl border border-gold/40 bg-panel p-6 text-center shadow-[0_0_40px_rgba(212,175,55,0.08)] sm:p-8">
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

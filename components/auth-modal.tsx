"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ACCOUNT_TIERS, type AccountTierId } from "@/lib/account-data";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, isEmail, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

export function AuthModal() {
  const router = useRouter();
  const { authOpen, closeAuth, authMode, setAuthMode, signupTier, setSignupTier, signIn } = useAuth();
  const [artistName, setArtistName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  if (!authOpen) return null;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (authMode === "signup" && artistName.trim().length < 2) {
      setError("Add an artist name.");
      return;
    }
    if (!isEmail(email)) {
      setError("Add a valid email.");
      return;
    }

    if (authMode === "signup") {
      const tier: AccountTierId = signupTier;
      signIn({
        artistName: artistName.trim() || email.split("@")[0] || "Producer",
        email,
        tier,
        daw: "Avid Pro Tools",
      });
      setArtistName("");
      setEmail("");
      setSignupTier("free");
      router.push("/account?welcome=1");
      return;
    }

    signIn({
      artistName: artistName.trim() || email.split("@")[0] || "Producer",
      email,
      tier: "free",
    });
    setArtistName("");
    setEmail("");
    router.push("/studio");
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/70" aria-label="Close auth" onClick={closeAuth} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-panel p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="auth-title" className="font-display text-2xl font-semibold text-foreground">
            {authMode === "signin" ? "Sign in" : "Create account"}
          </h2>
          <button type="button" onClick={closeAuth} className="text-sm text-secondary hover:text-foreground">
            Close
          </button>
        </div>
        <p className="mt-2 text-sm text-secondary">
          {authMode === "signin"
            ? "Pick up Your studio, downloads, submissions, and membership tier."
            : "Choose Free, Insider, or VIP to start. Free needs no card. Paid tiers create your profile with Stripe-ready checkout stubbed."}
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {authMode === "signup" ? (
            <>
              <Field label="Artist / display name" htmlFor="auth-name">
                <input
                  id="auth-name"
                  value={artistName}
                  onChange={(event) => setArtistName(event.target.value)}
                  className={inputClass}
                  placeholder="Your artist name"
                />
              </Field>

              <fieldset>
                <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">
                  Starting membership
                </legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {ACCOUNT_TIERS.map((tier) => {
                    const active = signupTier === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSignupTier(tier.id)}
                        aria-pressed={active}
                        className={cx(
                          "rounded-xl border px-3 py-3 text-left transition",
                          active ? "border-gold bg-canvas" : "border-line bg-canvas hover:border-gold/40",
                        )}
                      >
                        <span className="flex items-center justify-between gap-1">
                          <span className="text-sm font-semibold text-foreground">{tier.name}</span>
                          {tier.best ? <span className="text-[9px] font-bold text-gold uppercase">Best</span> : null}
                        </span>
                        <span className="mt-1 block text-xs font-semibold text-gold">
                          {tier.price === 0 ? "$0/mo" : money(tier.price) + "/mo"}
                        </span>
                        <span className="mt-1 block text-[11px] leading-4 text-muted">{tier.tagline}</span>
                      </button>
                    );
                  })}
                </div>
                {signupTier !== "free" ? (
                  <p className="mt-2 rounded-xl border border-gold/30 bg-canvas px-3 py-2 text-xs leading-5 text-secondary">
                    Stripe checkout is stubbed in this local build. Your {signupTier === "vip" ? "VIP" : "Insider"}{" "}
                    profile still saves — connect price IDs from .env.example before charging. Support:{" "}
                    <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
                      {STUDIO_EMAIL}
                    </a>
                    .
                  </p>
                ) : null}
              </fieldset>
            </>
          ) : null}

          <Field label="Email" htmlFor="auth-email">
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
              autoComplete="email"
            />
          </Field>

          {error ? <Banner tone="error">{error}</Banner> : null}

          <button type="submit" className={primaryButton}>
            {authMode === "signin"
              ? "Sign in"
              : signupTier === "free"
                ? "Create free account"
                : `Create ${signupTier === "vip" ? "VIP" : "Insider"} account`}
          </button>
        </form>

        <p className="mt-4 text-sm text-muted">
          {authMode === "signin" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="text-gold hover:underline"
                onClick={() => {
                  setAuthMode("signup");
                  setSignupTier("free");
                }}
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button type="button" className="text-gold hover:underline" onClick={() => setAuthMode("signin")}>
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

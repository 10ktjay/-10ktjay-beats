"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ACCOUNT_TIERS, type AccountTierId } from "@/lib/account-data";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, isEmail, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

async function startMembershipCheckout(tier: "insider" | "vip") {
  const response = await fetch("/api/checkout/membership", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tier }),
  });
  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    error?: string;
  } | null;
  if (!response.ok || !data?.ok || !data.url) {
    throw new Error(data?.error ?? "Membership checkout failed.");
  }
  window.location.href = data.url;
}

export function AuthModal() {
  const router = useRouter();
  const {
    authOpen,
    closeAuth,
    authMode,
    setAuthMode,
    signupTier,
    setSignupTier,
    signIn,
    supabaseReady,
  } = useAuth();
  const [artistName, setArtistName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (!authOpen) return null;

  async function onSubmit(event: FormEvent) {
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
    if (supabaseReady && password.trim().length < 6) {
      setError("Password must be at least 6 characters for Supabase Auth.");
      return;
    }

    setPending(true);
    try {
      if (authMode === "signup") {
        const tier: AccountTierId = signupTier;
        await signIn({
          artistName: artistName.trim() || email.split("@")[0] || "Producer",
          email,
          password,
          tier,
          daw: "Avid Pro Tools",
        });
        setArtistName("");
        setEmail("");
        setPassword("");
        setSignupTier("free");

        if (tier === "insider" || tier === "vip") {
          await startMembershipCheckout(tier);
          return;
        }

        closeAuth();
        router.push("/account?welcome=1");
        return;
      }

      await signIn({
        artistName: artistName.trim() || email.split("@")[0] || "Producer",
        email,
        password,
        tier: "free",
      });
      setArtistName("");
      setEmail("");
      setPassword("");
      closeAuth();
      router.push("/studio");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not authenticate.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-md"
        aria-label="Close auth"
        onClick={closeAuth}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="glass-panel relative z-10 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl p-5"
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
            ? supabaseReady
              ? "Sign in with your Supabase email and password to open Your studio."
              : "Pick up Your studio, downloads, submissions, and membership tier (local mock)."
            : "Choose Free, Insider, or VIP to start. Free needs no card. Paid tiers create your profile, then open Stripe Checkout."}
        </p>
        {supabaseReady ? (
          <p className="mt-2 text-xs text-gold">Supabase Auth connected · profiles sync to your project.</p>
        ) : (
          <p className="mt-2 text-xs text-muted">Supabase env missing — using local mock auth fallback.</p>
        )}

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
                    After your account is created, you’ll continue to Stripe Checkout for{" "}
                    {signupTier === "vip" ? "VIP" : "Insider"}. Support:{" "}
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

          {supabaseReady ? (
            <Field label="Password" htmlFor="auth-password" hint="Required for Supabase Auth (min 6 characters).">
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                autoComplete={authMode === "signup" ? "new-password" : "current-password"}
              />
            </Field>
          ) : null}

          {error ? <Banner tone="error">{error}</Banner> : null}

          <button type="submit" className={primaryButton} disabled={pending}>
            {pending
              ? signupTier !== "free" && authMode === "signup"
                ? "Creating account…"
                : "Working…"
              : authMode === "signin"
                ? "Sign in"
                : signupTier === "free"
                  ? "Create free account"
                  : `Create ${signupTier === "vip" ? "VIP" : "Insider"} & checkout`}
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

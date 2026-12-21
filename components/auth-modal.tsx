"use client";

import { LayoutGroup, motion } from "framer-motion";
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { ACCOUNT_TIERS, type AccountTierId } from "@/lib/account-data";
import { EmailConfirmRequiredError, formatAuthError } from "@/lib/auth/errors";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, isEmail, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { Portal } from "@/components/portal";
import { Banner, Field, inputClass, primaryButton, PopularBadge } from "@/components/ui";
import { createClientOrNull } from "@/utils/supabase/client";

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
  const formId = useId();
  const artistInputId = `${formId}-artist`;
  const emailInputId = `${formId}-email`;
  const passwordInputId = `${formId}-password`;
  const artistRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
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
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [forgotPending, setForgotPending] = useState(false);

  // Keep the sheet mounted while open so iOS autofill / keyboard resize cannot remount and wipe fields.
  useEffect(() => {
    if (!authOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [authOpen]);

  useEffect(() => {
    if (!authOpen) return;
    setError("");
    setNote("");
  }, [authOpen, authMode]);

  if (!authOpen) return null;

  function readField(ref: RefObject<HTMLInputElement | null>, fallback = "") {
    return (ref.current?.value ?? fallback).trim();
  }

  async function onForgotPassword() {
    setError("");
    setNote("");
    const email = readField(emailRef);
    if (!isEmail(email)) {
      setError("Enter your email above, then tap Forgot password.");
      return;
    }
    const client = createClientOrNull();
    if (!client) {
      setError("Password reset needs Supabase Auth configured.");
      return;
    }
    setForgotPending(true);
    try {
      const redirectTo = `${window.location.origin}/account`;
      const { error: resetError } = await client.auth.resetPasswordForEmail(email.toLowerCase(), {
        redirectTo,
      });
      if (resetError) {
        setError(resetError.message);
        return;
      }
      setNote("Check your email for a password reset link.");
    } catch (err) {
      setError(formatAuthError(err, "Could not send reset email."));
    } finally {
      setForgotPending(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNote("");

    // Read live DOM values so iOS autofill / autocorrect wins over stale React state.
    const form = event.currentTarget;
    const data = new FormData(form);
    const artistName = String(data.get("artistName") ?? readField(artistRef));
    const email = String(data.get("email") ?? readField(emailRef)).trim().toLowerCase();
    const password = String(data.get("password") ?? readField(passwordRef));

    if (authMode === "signup" && artistName.trim().length < 2) {
      setError("Artist / display name needs at least 2 characters.");
      artistRef.current?.focus();
      return;
    }
    if (!isEmail(email)) {
      setError("Add a valid email.");
      emailRef.current?.focus();
      return;
    }
    if (supabaseReady && password.trim().length < 6) {
      setError("Password must be at least 6 characters for Supabase Auth.");
      passwordRef.current?.focus();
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

        if (artistRef.current) artistRef.current.value = "";
        if (emailRef.current) emailRef.current.value = "";
        if (passwordRef.current) passwordRef.current.value = "";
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
      if (artistRef.current) artistRef.current.value = "";
      if (emailRef.current) emailRef.current.value = "";
      if (passwordRef.current) passwordRef.current.value = "";
      closeAuth();
      router.push("/studio");
    } catch (err) {
      if (err instanceof EmailConfirmRequiredError) {
        setError("");
        setNote(
          `Account created for ${err.email}. Check your email to confirm, then sign in.`,
        );
        setAuthMode("signin");
        return;
      }
      const message = formatAuthError(err);
      console.error("[auth-modal] authenticate failed", err);
      setError(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Portal>
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-md"
        aria-hidden="true"
        onClick={closeAuth}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="panel-modal relative z-10 max-h-[min(90dvh,100%)] w-full max-w-md min-w-0 overflow-y-auto overscroll-contain rounded-2xl p-5 sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="auth-title" className="font-display text-2xl font-semibold text-white">
            {authMode === "signin" ? "Sign in" : "Create account"}
          </h2>
          <button type="button" onClick={closeAuth} className="text-sm text-secondary hover:text-white">
            Close
          </button>
        </div>
        <p className="mt-2 text-sm leading-6 text-[#D1D5DB]">
          {authMode === "signin"
            ? "Welcome back — open Your studio, downloads, and bookings."
            : "Choose Free, Insider, or VIP. Free needs no card. Paid tiers continue to Stripe Checkout."}
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4" autoComplete="on">
          {authMode === "signup" ? (
            <>
              <Field label="Artist / display name" htmlFor={artistInputId}>
                <input
                  ref={artistRef}
                  id={artistInputId}
                  name="artistName"
                  type="text"
                  inputMode="text"
                  autoCapitalize="words"
                  autoCorrect="on"
                  autoComplete="nickname"
                  enterKeyHint="next"
                  className={inputClass}
                  placeholder="Your artist name"
                  defaultValue=""
                />
              </Field>

              <fieldset>
                <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">
                  Starting membership
                </legend>
                <LayoutGroup id="auth-signup-tiers">
                  <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
                    {ACCOUNT_TIERS.map((tier) => {
                      const active = signupTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setSignupTier(tier.id)}
                          aria-pressed={active}
                          className={cx(
                            "relative rounded-xl border px-3 py-3 text-left transition",
                            active
                              ? "border-transparent"
                              : "border-white/12 bg-black/30 hover:border-[#C81D48]/40",
                          )}
                        >
                          {active ? (
                            <motion.span
                              layoutId="auth-tier-active"
                              className="absolute inset-0 rounded-xl border border-[#C81D48] bg-white/[0.04] shadow-[0_0_16px_rgba(158,16,50,0.25)]"
                              transition={{ type: "spring", stiffness: 420, damping: 36 }}
                            />
                          ) : null}
                          <span className="relative z-[1] flex items-center justify-between gap-1">
                            <span className="text-sm font-semibold text-white">{tier.name}</span>
                            {tier.best ? <PopularBadge /> : null}
                          </span>
                          <span className="relative z-[1] mt-1 block text-xs font-semibold text-[#C81D48]">
                            {tier.price === 0 ? "$0/mo" : money(tier.price) + "/mo"}
                          </span>
                          <span className="relative z-[1] mt-1 block text-[11px] leading-4 text-[#D1D5DB]">{tier.tagline}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
                {signupTier !== "free" ? (
                  <p className="mt-2 rounded-xl border border-[#C81D48]/30 bg-black/30 px-3 py-2 text-xs leading-5 text-[#D1D5DB]">
                    After your account is created, you’ll continue to Stripe Checkout for{" "}
                    {signupTier === "vip" ? "VIP" : "Insider"}. Support:{" "}
                    <a className="text-[#C81D48] hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
                      {STUDIO_EMAIL}
                    </a>
                    .
                  </p>
                ) : null}
              </fieldset>
            </>
          ) : null}

          <Field label="Email" htmlFor={emailInputId}>
            <input
              ref={emailRef}
              id={emailInputId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              enterKeyHint="next"
              className={inputClass}
              defaultValue=""
            />
          </Field>

          {supabaseReady ? (
            <div>
              <Field label="Password" htmlFor={passwordInputId} hint="Min 6 characters.">
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id={passwordInputId}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                    enterKeyHint="done"
                    className={cx(inputClass, "pr-12")}
                    defaultValue=""
                  />
                  <button
                    type="button"
                    className="absolute top-1/2 right-3 z-10 -translate-y-1/2 text-muted transition hover:text-white"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </Field>
              {authMode === "signin" ? (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#C81D48] hover:underline"
                    disabled={forgotPending}
                    onClick={() => void onForgotPassword()}
                  >
                    {forgotPending ? "Sending…" : "Forgot password?"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? <Banner tone="error">{error}</Banner> : null}
          {note ? <Banner tone="ok">{note}</Banner> : null}

          <button type="submit" className={primaryButton + " w-full"} disabled={pending}>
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

        <p className="mt-4 text-center text-sm text-muted">
          {authMode === "signin" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="font-semibold text-[#C81D48] hover:underline"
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
              <button
                type="button"
                className="font-semibold text-[#C81D48] hover:underline"
                onClick={() => setAuthMode("signin")}
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
    </Portal>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 5c5.5 0 9.5 4.5 10.5 6-.9 1.6-4.8 6-10.5 6S2.5 12.6 1.5 11C2.5 9.5 6.5 5 12 5zm0 2c-3.9 0-7.1 2.9-8.3 4 1.1 1.1 4.2 4 8.3 4s7.2-2.9 8.3-4c-1.1-1.1-4.3-4-8.3-4zm0 2.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z"
      />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.3 2.9 2 4.2l3.1 3.1C3.5 8.5 2.2 9.9 1.5 11c1 1.6 4.9 6 10.5 6 1.7 0 3.2-.4 4.5-1l2.7 2.7 1.3-1.3L3.3 2.9zM12 7c-1.1 0-2.1.4-2.9 1l1.5 1.5c.4-.2.9-.3 1.4-.3a2.8 2.8 0 0 1 2.8 2.8c0 .5-.1 1-.3 1.4l1.5 1.5c.6-.8 1-1.8 1-2.9A4.8 4.8 0 0 0 12 7zm8.5 4c-.4.7-1.2 1.9-2.4 3.1l-1.4-1.4c.8-.8 1.4-1.6 1.8-2.1C17.2 9.4 14.8 7.5 12 7.1V5c5.5 0 9.5 4.5 10.5 6z"
      />
    </svg>
  );
}

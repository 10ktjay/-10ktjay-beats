"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatAuthError } from "@/lib/auth/errors";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

export function ResetPasswordForm() {
  const router = useRouter();
  const { completePasswordRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    try {
      await completePasswordRecovery(password);
      setSuccess("Password updated. Taking you to your account…");
      window.setTimeout(() => {
        router.replace("/account");
        router.refresh();
      }, 900);
    } catch (err) {
      console.error("[reset-password] update failed", err);
      setError(formatAuthError(err, "Could not update password."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto w-[calc(100%-2rem)] max-w-md px-0 py-12 sm:py-16">
      <div className="glass-panel rounded-2xl border-gold/40 p-6 shadow-[0_0_40px_rgba(225,29,72,0.12)] sm:p-8">
        <BrandLogo
          variant="compact"
          href="/"
          className="mx-auto mb-6 w-[9.5rem]"
          imgClassName="object-contain"
          priority
        />
        <p className="text-center text-xs font-semibold tracking-[0.18em] text-gold uppercase">Password reset</p>
        <h1 className="mt-3 text-center font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Set new password
        </h1>
        <p className="mt-3 text-center text-sm leading-6 text-secondary">
          Choose a new password for your 10K UNDERGROUNDMIX account.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-3" autoComplete="on">
          <Field label="New password" htmlFor="reset-password">
            <input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              enterKeyHint="next"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
              required
              minLength={6}
            />
          </Field>
          <Field label="Confirm password" htmlFor="reset-password-confirm">
            <input
              id="reset-password-confirm"
              name="passwordConfirm"
              type="password"
              autoComplete="new-password"
              enterKeyHint="done"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={inputClass}
              required
              minLength={6}
            />
          </Field>
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <button type="submit" className={`${primaryButton} w-full`} disabled={pending || Boolean(success)}>
            {pending ? "Saving…" : "Update password"}
          </button>
        </form>
      </div>
    </section>
  );
}

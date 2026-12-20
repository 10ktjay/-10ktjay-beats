"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ACCOUNT_TIERS,
  DAW_OPTIONS,
  tierActionLabel,
  type AccountTierId,
  type DawOption,
  type NotificationPrefs,
} from "@/lib/account-data";
import { isOwnerAccount } from "@/lib/auth/permissions";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, money } from "@/lib/format";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { DeleteAccountZone } from "@/components/delete-account-zone";
import { OwnerCommandCenter } from "@/components/owner-command-center";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { SignInGate } from "@/components/sign-in-gate";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

export function AccountView() {
  const { user, passwordRecovery, loading } = useAuth();
  const [welcome] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("welcome") === "1";
  });

  // Recovery UI first — never bounce through Suspense / Members Only.
  if (passwordRecovery) {
    return <ResetPasswordForm />;
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-muted">
        Checking your session…
      </div>
    );
  }

  return (
    <SignInGate
      title="Sign in to access your profile & settings"
      description="Edit display name, artist/DAW, email, notifications, and membership once you are authenticated."
    >
      {user ? <AccountForm key={`${user.email}-${user.tier}`} welcome={welcome} /> : null}
    </SignInGate>
  );
}

function AccountForm({ welcome }: { welcome: boolean }) {
  const { user, updateProfile, setTier, signOut, clearJustSignedUp, justSignedUp } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [artistName, setArtistName] = useState(user?.artistName ?? "");
  const [daw, setDaw] = useState<DawOption | "">(user?.daw ?? "Avid Pro Tools");
  const [email, setEmail] = useState(user?.email ?? "");
  const [notifications, setNotifications] = useState<NotificationPrefs>(
    user?.notifications ?? {
      drops: true,
      orderUpdates: true,
      reactFeedback: true,
      mixStatus: true,
    },
  );
  const [saved, setSaved] = useState("");
  const [tierNote, setTierNote] = useState("");

  useEffect(() => {
    if (welcome || justSignedUp) {
      setSaved("Welcome — finish Profile & Settings below. Tier changes log to Your studio → History.");
      clearJustSignedUp();
    }
  }, [welcome, justSignedUp, clearJustSignedUp]);

  if (!user) return null;

  async function onSave(event: FormEvent) {
    event.preventDefault();
    try {
      await updateProfile({ displayName, artistName, daw, email, notifications });
      setSaved("Profile & settings saved. Logged to Your studio History.");
    } catch (err) {
      setSaved(err instanceof Error ? err.message : "Could not save profile.");
    }
  }

  async function onTier(tier: AccountTierId) {
    if (!user) return;
    if (user.tier === tier) {
      setTierNote("That is already your current plan.");
      return;
    }
    try {
      if (tier === "insider" || tier === "vip") {
        const response = await fetch("/api/checkout/membership", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tier }),
        });
        const data = (await response.json().catch(() => null)) as {
          ok?: boolean;
          url?: string;
          stubbed?: boolean;
          error?: string;
          message?: string;
        } | null;
        if (!response.ok || !data?.ok || !data.url) {
          throw new Error(data?.error ?? "Membership checkout failed.");
        }
        if (data.stubbed) {
          await setTier(tier);
          setTierNote(data.message ?? "Stripe stubbed — membership saved.");
        }
        window.location.href = data.url;
        return;
      }

      await setTier("free");
      setTierNote("Switched to Free. Change logged to Your studio History.");
    } catch (err) {
      setTierNote(err instanceof Error ? err.message : "Could not update tier.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <BrandLogo
        variant="compact"
        href="/"
        className="mb-6 w-[10rem] sm:w-[12rem]"
        imgClassName="object-contain object-left"
        priority
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Profile & Settings</h1>
          <p className="mt-1 text-sm text-muted">
            {user.displayName} · {ACCOUNT_TIERS.find((tier) => tier.id === user.tier)?.name ?? "Free"}
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/studio?tab=history" className="text-secondary hover:text-foreground">
            Activity history
          </Link>
          <Link href="/studio" className="text-secondary hover:text-foreground">
            Your studio
          </Link>
          <button type="button" className="text-secondary hover:text-foreground" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>

      {(welcome || justSignedUp) && !saved ? (
        <div className="mt-4">
          <Banner tone="ok">Account created. Confirm your profile, DAW, and membership below.</Banner>
        </div>
      ) : null}

      <form onSubmit={onSave} className="mt-6 space-y-3 rounded-2xl border border-line bg-panel p-5">
        <Field label="Display name" htmlFor="account-display">
          <input
            id="account-display"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Artist name" htmlFor="account-artist">
          <input
            id="account-artist"
            value={artistName}
            onChange={(event) => setArtistName(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Artist / DAW" htmlFor="account-daw" hint="Includes Avid Pro Tools for 24-bit WAV / stem sessions.">
          <select
            id="account-daw"
            value={daw}
            onChange={(event) => setDaw(event.target.value as DawOption | "")}
            className={inputClass}
          >
            <option value="">Select your DAW</option>
            {DAW_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Contact email"
          htmlFor="account-email"
          hint={`Order and membership support: ${STUDIO_EMAIL}`}
        >
          <input
            id="account-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
          />
        </Field>

        <fieldset className="rounded-xl border border-line bg-canvas p-3">
          <legend className="px-1 text-xs font-semibold tracking-wide text-secondary uppercase">
            Notification preferences
          </legend>
          <div className="mt-2 space-y-2">
            {(
              [
                { key: "drops", label: "New beat drops & vault releases" },
                { key: "orderUpdates", label: "Order and download updates" },
                { key: "reactFeedback", label: "Listen & React feedback" },
                { key: "mixStatus", label: "Booking status" },
              ] as const
            ).map((item) => (
              <label key={item.key} className="flex items-center gap-3 text-sm text-secondary">
                <input
                  type="checkbox"
                  checked={notifications[item.key]}
                  onChange={(event) =>
                    setNotifications((prev) => ({ ...prev, [item.key]: event.target.checked }))
                  }
                  className="h-4 w-4 accent-gold"
                />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>

        {saved ? <Banner tone="ok">{saved}</Banner> : null}
        <button type="submit" className={primaryButton}>
          Save profile & settings
        </button>
      </form>

      <div className="mt-5 rounded-2xl border border-line bg-panel p-5">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Membership tier</p>
        <p className="mt-2 font-display text-xl font-semibold text-foreground">
          {ACCOUNT_TIERS.find((tier) => tier.id === user.tier)?.name ?? "Free"}
        </p>
        <p className="mt-1 text-sm text-secondary">
          Changes log to{" "}
          <Link href="/studio?tab=history" className="text-gold hover:underline">
            Your studio → History
          </Link>
          . Paid plans use stubbed Stripe checkout.
        </p>
        <ul className="mt-4 space-y-2">
          {ACCOUNT_TIERS.map((tier) => {
            const label = tierActionLabel(user.tier, tier.id);
            const current = user.tier === tier.id;
            return (
              <li key={tier.id}>
                <button
                  type="button"
                  disabled={current}
                  onClick={() => onTier(tier.id)}
                  className={cx(
                    "flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm disabled:opacity-80",
                    current ? "border-gold bg-canvas" : "border-line bg-canvas hover:border-gold/50",
                  )}
                >
                  <span>
                    <span className="font-semibold text-foreground">{tier.name}</span>
                    {tier.best ? <span className="ml-2 text-[10px] font-bold text-gold uppercase">Best Value</span> : null}
                    <span className="mt-0.5 block text-xs text-muted">{tier.tagline}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold text-gold">
                      {tier.price === 0 ? "$0" : `${money(tier.price)}/mo`}
                    </span>
                    <span className="text-[11px] text-muted">{label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {tierNote ? (
          <div className="mt-3">
            <Banner tone="ok">{tierNote}</Banner>
          </div>
        ) : null}
        <Link href="/members" className="mt-4 inline-flex text-sm text-gold hover:underline">
          Compare memberships
        </Link>
      </div>

      {isOwnerAccount({ email: user.email, role: user.role }) ? (
        <div className="mt-5">
          <OwnerCommandCenter />
        </div>
      ) : null}

      <DeleteAccountZone />
    </div>
  );
}

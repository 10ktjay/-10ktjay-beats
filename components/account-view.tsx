"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ACCOUNT_TIERS,
  DAW_OPTIONS,
  tierActionLabel,
  type AccountTierId,
  type DawOption,
  type HistoryEvent,
  type NotificationPrefs,
  type OrderRecord,
  type ReactSubmission,
} from "@/lib/account-data";
import { hasAnyOccAccess } from "@/lib/auth/permissions";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, money } from "@/lib/format";
import {
  cleanSocialUrl,
  CREATOR_ROLES,
  PRO_SOCIETIES,
  socialHref,
  socialLabel,
  type CreatorRole,
  type ProSociety,
} from "@/lib/social-links";
import {
  fetchOrders,
  fetchReactions,
} from "@/lib/supabase/studio";
import {
  AMBIENT_VOLUME_DEFAULT,
  AMBIENT_VOLUME_MAX,
  AMBIENT_VOLUME_MIN,
  AMBIENT_VOLUME_STEP,
  ambientVolumePercent,
} from "@/lib/ambient-bed";
import { AccountBackButton } from "@/components/account-back-button";
import { useAmbientBed } from "@/components/ambient-bed-provider";
import { useAuth } from "@/components/auth-provider";
import { DeleteAccountZone } from "@/components/delete-account-zone";
import { OwnerCommandCenter } from "@/components/owner-command-center";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { SignInGate } from "@/components/sign-in-gate";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { createClientOrNull } from "@/utils/supabase/client";

type MainTab = "activity" | "info";
type SettingsSection = "profile" | "socials" | "billing" | "security" | "notifications" | "audio";
type ViewMode = "profile" | "settings";

const SETTINGS_SECTIONS: Array<{ id: SettingsSection; label: string; icon: string }> = [
  { id: "profile", label: "Profile", icon: "◎" },
  { id: "socials", label: "Socials", icon: "@" },
  { id: "audio", label: "Audio", icon: "♪" },
  { id: "billing", label: "Subscription", icon: "◇" },
  { id: "security", label: "Security", icon: "▣" },
  { id: "notifications", label: "Notifications", icon: "◉" },
];

const glass =
  "rounded-2xl border border-white/[0.08] bg-white/[0.03] shadow-[0_0_40px_rgba(0,0,0,0.35)] backdrop-blur-xl";
const accent = "#E11D2E";

function tierLabel(tier: AccountTierId) {
  return ACCOUNT_TIERS.find((item) => item.id === tier)?.name ?? "Free";
}

function readViewFromUrl(): { view: ViewMode; section: SettingsSection; tab: MainTab } {
  if (typeof window === "undefined") {
    return { view: "profile", section: "profile", tab: "activity" };
  }
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view") === "settings" ? "settings" : "profile";
  const sectionRaw = params.get("section") as SettingsSection | null;
  const section = SETTINGS_SECTIONS.some((item) => item.id === sectionRaw)
    ? (sectionRaw as SettingsSection)
    : "profile";
  const tab = params.get("tab") === "info" ? "info" : "activity";
  return { view, section, tab };
}

export function AccountView() {
  const { user, passwordRecovery, loading } = useAuth();
  const [welcome] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("welcome") === "1";
  });

  if (passwordRecovery) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
        <AccountBackButton className="mb-4 sm:mb-5" />
        <ResetPasswordForm />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
        <AccountBackButton className="mb-4 sm:mb-5" />
        <div className="py-12 text-center text-sm text-muted">Checking your session…</div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <div className="mx-auto max-w-3xl px-4 pt-4 sm:pt-5">
          <AccountBackButton />
        </div>
      ) : null}
      <SignInGate
        title="Sign in to access your profile & settings"
        description="Edit display name, artist/DAW, email, notifications, and membership once you are authenticated."
      >
        {user ? <AccountShell key={`${user.email}-${user.tier}`} welcome={welcome} /> : null}
      </SignInGate>
    </>
  );
}

function AccountShell({ welcome }: { welcome: boolean }) {
  const { user, activityLog, updateProfile, setTier, signOut, clearJustSignedUp, justSignedUp } =
    useAuth();
  const ambient = useAmbientBed();
  const initial = useMemo(() => readViewFromUrl(), []);
  const [view, setView] = useState<ViewMode>(initial.view);
  const [mainTab, setMainTab] = useState<MainTab>(initial.tab);
  const [section, setSection] = useState<SettingsSection>(initial.section);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reactions, setReactions] = useState<ReactSubmission[]>([]);
  const [saved, setSaved] = useState("");
  const [tierNote, setTierNote] = useState("");
  const [avatarPending, setAvatarPending] = useState(false);
  const [passwordNote, setPasswordNote] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [artistName, setArtistName] = useState(user?.artistName ?? "");
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [location, setLocation] = useState(user?.location ?? "");
  const [socialInstagram, setSocialInstagram] = useState(user?.socialInstagram ?? "");
  const [socialX, setSocialX] = useState(user?.socialX ?? "");
  const [creatorRole, setCreatorRole] = useState<CreatorRole>(user?.creatorRole ?? "");
  const [proSociety, setProSociety] = useState<ProSociety>(user?.proSociety ?? "");
  const [ipiCae, setIpiCae] = useState(user?.ipiCae ?? "");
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

  useEffect(() => {
    if (welcome || justSignedUp) {
      setSaved("Welcome — finish your profile below.");
      clearJustSignedUp();
      setView("settings");
      setSection("profile");
    }
  }, [welcome, justSignedUp, clearJustSignedUp]);

  useEffect(() => {
    if (!user?.id) return;
    const client = createClientOrNull();
    if (!client) return;
    let active = true;
    Promise.all([
      fetchOrders(client, user.id).catch(() => [] as OrderRecord[]),
      fetchReactions(client, user.id).catch(() => [] as ReactSubmission[]),
    ]).then(([nextOrders, nextReactions]) => {
      if (!active) return;
      setOrders(nextOrders);
      setReactions(nextReactions);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (view === "settings") params.set("view", "settings");
    else params.delete("view");
    if (view === "settings") params.set("section", section);
    else params.delete("section");
    if (view === "profile" && mainTab === "info") params.set("tab", "info");
    else params.delete("tab");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState(null, "", next);
  }, [view, section, mainTab]);

  if (!user) return null;
  const account = user;

  async function onSaveProfile(event: FormEvent) {
    event.preventDefault();
    setSaved("");
    try {
      await updateProfile({
        displayName,
        artistName,
        firstName,
        lastName,
        bio,
        location,
        socialInstagram,
        socialX,
        creatorRole,
        proSociety,
        ipiCae,
        daw,
        email,
        notifications,
      });
      setSaved("Profile saved.");
    } catch (err) {
      setSaved(err instanceof Error ? err.message : "Could not save profile.");
    }
  }

  async function onAvatarChange(file: File | null) {
    if (!file) return;
    setAvatarPending(true);
    setSaved("");
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      const uploaded = await uploadFileDirectToR2(file, "avatars");
      const response = await fetch("/api/account/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          avatarKey: uploaded.key,
          avatarUrl: uploaded.url,
          contentType: uploaded.contentType,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        avatarUrl?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        throw new Error(`[save] ${formatHttpError(response, data, "Avatar save failed.")}`);
      }
      await updateProfile({ avatarUrl: data.avatarUrl ?? null });
      setSaved("Avatar updated.");
    } catch (err) {
      setSaved(err instanceof Error ? err.message : "Avatar upload failed.");
    } finally {
      setAvatarPending(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onTier(tier: AccountTierId) {
    if (account.tier === tier) {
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
      setTierNote("Switched to Free.");
    } catch (err) {
      setTierNote(err instanceof Error ? err.message : "Could not update tier.");
    }
  }

  async function onChangePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordNote("");
    if (newPassword.length < 6) {
      setPasswordNote("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNote("Passwords do not match.");
      return;
    }
    const client = createClientOrNull();
    if (!client) {
      setPasswordNote("Auth is not configured.");
      return;
    }
    setPasswordPending(true);
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNote("Password updated.");
    } catch (err) {
      setPasswordNote(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setPasswordPending(false);
    }
  }

  const igHref = socialHref(user.socialInstagram, "instagram");
  const xHref = socialHref(user.socialX, "x");
  const roleLabel = CREATOR_ROLES.find((item) => item.id === user.creatorRole)?.label;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 pb-8 sm:pt-5 sm:pb-10">
      <AccountBackButton className="mb-5" />

      {/* Profile header */}
      <header className={cx(glass, "p-5 sm:p-6")}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <div
              className="grid h-20 w-20 place-items-center overflow-hidden rounded-full border-2 border-white/10 bg-[#141414] text-2xl font-semibold text-white"
              style={{ boxShadow: `0 0 0 2px ${accent}33` }}
            >
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                user.initial
              )}
            </div>
            <button
              type="button"
              disabled={avatarPending}
              onClick={() => fileRef.current?.click()}
              className="absolute -right-1 -bottom-1 rounded-full border border-white/15 bg-[#0D0D0D] px-2 py-1 text-[10px] font-semibold tracking-wide text-white uppercase"
              style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${accent})` }}
            >
              {avatarPending ? "…" : "Upload"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(event) => void onAvatarChange(event.target.files?.[0] ?? null)}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="micro-label mb-1.5">Account</p>
              <h1 className="truncate font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                {user.displayName}
              </h1>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase"
                style={{ background: accent }}
              >
                {tierLabel(user.tier)}
              </span>
            </div>
            <p className="mt-1 truncate text-sm text-[#A1A1AA]">
              {user.artistName && user.artistName !== user.displayName ? `${user.artistName} · ` : null}
              {user.email}
            </p>
            {roleLabel || user.location ? (
              <p className="mt-1 text-xs text-[#71717A]">
                {[roleLabel, user.location].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={cx(primaryButton, "border-0")}
              style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${accent})` }}
              onClick={() => {
                setView("settings");
                setSection("profile");
              }}
            >
              Edit profile
            </button>
            <button type="button" className={ghostButton} onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </div>

        {saved ? (
          <div className="mt-4">
            <Banner tone={saved.toLowerCase().includes("could not") || saved.toLowerCase().includes("fail") ? "error" : "ok"}>
              {saved}
            </Banner>
          </div>
        ) : null}
      </header>

      {/* View switcher */}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setView("profile")}
          className={cx(
            "rounded-full px-4 py-2 text-sm font-semibold transition",
            view === "profile" ? "text-white" : "text-[#A1A1AA] hover:text-white",
          )}
          style={view === "profile" ? { background: accent } : undefined}
        >
          Profile
        </button>
        <button
          type="button"
          onClick={() => setView("settings")}
          className={cx(
            "rounded-full px-4 py-2 text-sm font-semibold transition",
            view === "settings" ? "text-white" : "text-[#A1A1AA] hover:text-white",
          )}
          style={view === "settings" ? { background: accent } : undefined}
        >
          Account settings
        </button>
      </div>

      {view === "profile" ? (
        <div className="mt-5">
          <div className={cx(glass, "flex gap-1 p-1")}>
            {(
              [
                { id: "activity", label: "Activity / Orders" },
                { id: "info", label: "Info" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMainTab(item.id)}
                className={cx(
                  "flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  mainTab === item.id ? "bg-white/[0.08] text-white" : "text-[#A1A1AA] hover:text-white",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mainTab === "activity" ? (
            <div className="mt-4 space-y-4">
              <ActivityCard
                title="Purchased / orders"
                empty="No purchases yet."
                actionHref="/studio?tab=orders"
                actionLabel="Open orders"
                count={orders.length}
              >
                {orders.slice(0, 6).map((order) => (
                  <li key={order.id} className="border-b border-white/[0.06] py-3 last:border-0">
                    <p className="font-semibold text-white">{order.id}</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {order.date} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"} ·{" "}
                      {money(order.total)}
                    </p>
                    <p className="mt-1 text-xs text-[#71717A]">{order.items.join(" · ")}</p>
                  </li>
                ))}
              </ActivityCard>

              <ActivityCard
                title="Downloads & favorites"
                empty="Your library lives in Studio."
                actionHref="/studio?tab=library"
                actionLabel="Open library"
              >
                <li className="py-3 text-sm text-[#A1A1AA]">
                  Licensed beats and re-downloads are in{" "}
                  <Link href="/studio?tab=library" className="font-semibold hover:underline" style={{ color: accent }}>
                    Your studio → Library
                  </Link>
                  .
                </li>
              </ActivityCard>

              <ActivityCard
                title="Listen & React"
                empty="No reaction submissions yet."
                actionHref="/react"
                actionLabel="Submit a track"
                count={reactions.length}
              >
                {reactions.slice(0, 6).map((item) => (
                  <li key={item.id} className="border-b border-white/[0.06] py-3 last:border-0">
                    <p className="font-semibold text-white">{item.trackTitle}</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {item.submittedAt} · {item.status} · {item.consent}
                    </p>
                  </li>
                ))}
              </ActivityCard>

              <ActivityCard
                title="Recent activity"
                empty="No activity yet."
                actionHref="/studio?tab=history"
                actionLabel="Full history"
                count={activityLog.length}
              >
                {activityLog.slice(0, 8).map((event: HistoryEvent) => (
                  <li key={event.id} className="border-b border-white/[0.06] py-3 last:border-0">
                    <p className="font-semibold text-white">{event.title}</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      {event.at.slice(0, 10)} · {event.detail}
                    </p>
                  </li>
                ))}
              </ActivityCard>
            </div>
          ) : (
            <div className={cx(glass, "mt-4 space-y-4 p-5")}>
              {user.bio ? (
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">Bio</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#E4E4E7]">{user.bio}</p>
                </div>
              ) : (
                <p className="text-sm text-[#A1A1AA]">Add a bio in Edit profile.</p>
              )}
              <dl className="grid gap-3 sm:grid-cols-2">
                <InfoRow label="Location" value={user.location || "—"} />
                <InfoRow label="Role" value={roleLabel || "—"} />
                <InfoRow label="DAW" value={user.daw || "—"} />
                <InfoRow
                  label="PRO / IPI"
                  value={
                    user.proSociety || user.ipiCae
                      ? [user.proSociety, user.ipiCae].filter(Boolean).join(" · ")
                      : "—"
                  }
                />
              </dl>
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">Socials</p>
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  {igHref ? (
                    <a
                      href={igHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold hover:underline"
                      style={{ color: accent }}
                    >
                      IG {socialLabel(user.socialInstagram)}
                    </a>
                  ) : (
                    <span className="text-[#71717A]">IG —</span>
                  )}
                  {xHref ? (
                    <a
                      href={xHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold hover:underline"
                      style={{ color: accent }}
                    >
                      X {socialLabel(user.socialX)}
                    </a>
                  ) : (
                    <span className="text-[#71717A]">X —</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
          {/* Mobile section selector */}
          <div className="lg:hidden">
            <label className="sr-only" htmlFor="settings-section">
              Settings section
            </label>
            <select
              id="settings-section"
              className={inputClass}
              value={section}
              onChange={(event) => setSection(event.target.value as SettingsSection)}
            >
              {SETTINGS_SECTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icon} {item.label}
                </option>
              ))}
            </select>
          </div>

          <nav className={cx(glass, "hidden p-2 lg:block")} aria-label="Account settings">
            {SETTINGS_SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cx(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition",
                  section === item.id ? "bg-white/[0.08] text-white" : "text-[#A1A1AA] hover:text-white",
                )}
              >
                <span className="w-5 text-center opacity-70">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>

          <div className={cx(glass, "p-5")}>
            {section === "profile" || section === "socials" || section === "notifications" ? (
              <form onSubmit={onSaveProfile} className="space-y-3">
                {section === "profile" ? (
                  <>
                    <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">Profile</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="First name" htmlFor="first-name">
                        <input
                          id="first-name"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className={inputClass}
                          autoComplete="given-name"
                        />
                      </Field>
                      <Field label="Last name" htmlFor="last-name">
                        <input
                          id="last-name"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className={inputClass}
                          autoComplete="family-name"
                        />
                      </Field>
                    </div>
                    <Field label="Display name" htmlFor="display-name">
                      <input
                        id="display-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Artist / producer name" htmlFor="artist-name">
                      <input
                        id="artist-name"
                        value={artistName}
                        onChange={(e) => setArtistName(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Location (City, State)" htmlFor="location">
                      <input
                        id="location"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className={inputClass}
                        placeholder="Atlanta, GA"
                      />
                    </Field>
                    <Field label="Bio" htmlFor="bio">
                      <textarea
                        id="bio"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        className={cx(inputClass, "min-h-28")}
                        maxLength={500}
                      />
                    </Field>
                    <Field label="Role" htmlFor="creator-role">
                      <select
                        id="creator-role"
                        value={creatorRole}
                        onChange={(e) => setCreatorRole(e.target.value as CreatorRole)}
                        className={inputClass}
                      >
                        <option value="">Optional</option>
                        {CREATOR_ROLES.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Artist / DAW" htmlFor="daw">
                      <select
                        id="daw"
                        value={daw}
                        onChange={(e) => setDaw(e.target.value as DawOption | "")}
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
                    <Field label="Contact email" htmlFor="email" hint={`Support: ${STUDIO_EMAIL}`}>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <div className={cx(glass, "space-y-3 border-white/[0.06] p-4")}>
                      <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">
                        PRO / IPI (optional)
                      </p>
                      <Field label="PRO society" htmlFor="pro">
                        <select
                          id="pro"
                          value={proSociety}
                          onChange={(e) => setProSociety(e.target.value as ProSociety)}
                          className={inputClass}
                        >
                          <option value="">None</option>
                          {PRO_SOCIETIES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="IPI / CAE number" htmlFor="ipi" hint="Used on split sheets when you buy leases.">
                        <input
                          id="ipi"
                          value={ipiCae}
                          onChange={(e) => setIpiCae(e.target.value)}
                          className={inputClass}
                          placeholder="00000000000"
                        />
                      </Field>
                    </div>
                  </>
                ) : null}

                {section === "socials" ? (
                  <>
                    <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">Socials</p>
                    <Field
                      label="Instagram"
                      htmlFor="ig"
                      hint="Paste a profile URL or @handle — tracking params are stripped."
                    >
                      <input
                        id="ig"
                        value={socialInstagram}
                        onChange={(e) => setSocialInstagram(e.target.value)}
                        onBlur={() => setSocialInstagram(cleanSocialUrl(socialInstagram))}
                        className={inputClass}
                        placeholder="@handle or instagram.com/…"
                        autoCapitalize="none"
                        autoCorrect="off"
                      />
                    </Field>
                    <Field label="X (Twitter)" htmlFor="x" hint="Paste a profile URL or @handle.">
                      <input
                        id="x"
                        value={socialX}
                        onChange={(e) => setSocialX(e.target.value)}
                        onBlur={() => setSocialX(cleanSocialUrl(socialX))}
                        className={inputClass}
                        placeholder="@handle or x.com/…"
                        autoCapitalize="none"
                        autoCorrect="off"
                      />
                    </Field>
                  </>
                ) : null}

                {section === "notifications" ? (
                  <>
                    <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">
                      Notifications
                    </p>
                    <div className="space-y-2">
                      {(
                        [
                          { key: "drops", label: "New beat drops & vault releases" },
                          { key: "orderUpdates", label: "Order and download updates" },
                          { key: "reactFeedback", label: "Listen & React feedback" },
                          { key: "mixStatus", label: "Booking status" },
                        ] as const
                      ).map((item) => (
                        <label key={item.key} className="flex items-center gap-3 text-sm text-[#D4D4D8]">
                          <input
                            type="checkbox"
                            checked={notifications[item.key]}
                            onChange={(event) =>
                              setNotifications((prev) => ({ ...prev, [item.key]: event.target.checked }))
                            }
                            className="h-4 w-4"
                            style={{ accentColor: accent }}
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                  </>
                ) : null}

                <button
                  type="submit"
                  className={cx(primaryButton, "mt-2 border-0")}
                  style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${accent})` }}
                >
                  Save changes
                </button>
              </form>
            ) : null}

            {section === "audio" ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">
                  Background audio
                </p>
                <p className="text-sm text-[#A1A1AA]">
                  Optional Jazz/Blues bed. Off by default. Auto-mutes when beats or other media play. Stored
                  only in this browser — never sent to the server.
                </p>
                <label className="flex items-center gap-3 text-sm text-[#D4D4D8]">
                  <input
                    type="checkbox"
                    checked={ambient.enabled}
                    onChange={(event) => ambient.setEnabled(event.target.checked)}
                    className="h-4 w-4"
                    style={{ accentColor: accent }}
                  />
                  Background Jazz Blues
                </label>
                <Field
                  label={`Bed volume · ${ambientVolumePercent(ambient.volume)}`}
                  htmlFor="ambient-volume"
                  hint={`Range ${AMBIENT_VOLUME_MIN.toFixed(2)}–${AMBIENT_VOLUME_MAX.toFixed(2)} (default ${AMBIENT_VOLUME_DEFAULT.toFixed(2)}).`}
                >
                  <input
                    id="ambient-volume"
                    type="range"
                    min={AMBIENT_VOLUME_MIN}
                    max={AMBIENT_VOLUME_MAX}
                    step={AMBIENT_VOLUME_STEP}
                    value={ambient.volume}
                    onChange={(event) => ambient.setVolume(Number(event.target.value))}
                    className="w-full"
                    style={{ accentColor: accent }}
                    disabled={!ambient.enabled}
                  />
                </Field>
                {ambient.autoMuted ? (
                  <Banner tone="ok">
                    Muted while other site audio is playing — volume will restore when they stop.
                  </Banner>
                ) : null}
              </div>
            ) : null}

            {section === "billing" ? (
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">
                  Subscription / Billing
                </p>
                <p className="mt-2 font-display text-xl font-semibold text-white">{tierLabel(user.tier)}</p>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  Paid plans open Stripe Checkout. Changes also log to{" "}
                  <Link href="/studio?tab=history" className="hover:underline" style={{ color: accent }}>
                    Studio → History
                  </Link>
                  .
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
                          onClick={() => void onTier(tier.id)}
                          className={cx(
                            "flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm disabled:opacity-80",
                            current
                              ? "border-[#E11D2E]/50 bg-white/[0.04]"
                              : "border-white/[0.08] bg-white/[0.03] transition hover:border-white/[0.12] hover:bg-white/[0.055]",
                          )}
                        >
                          <span>
                            <span className="font-semibold text-white">{tier.name}</span>
                            {tier.best ? (
                              <span className="ml-2 text-[10px] font-bold uppercase" style={{ color: accent }}>
                                Best Value
                              </span>
                            ) : null}
                            <span className="mt-0.5 block text-xs text-muted">{tier.tagline}</span>
                          </span>
                          <span className="text-right">
                            <span className="block font-semibold" style={{ color: accent }}>
                              {tier.price === 0 ? "$0" : `${money(tier.price)}/mo`}
                            </span>
                            <span className="text-[11px] text-[#71717A]">{label}</span>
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
                <Link href="/members" className="mt-4 inline-flex text-sm hover:underline" style={{ color: accent }}>
                  Compare memberships
                </Link>
              </div>
            ) : null}

            {section === "security" ? (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">
                    Security & access
                  </p>
                  <form onSubmit={onChangePassword} className="mt-3 space-y-3">
                    <Field label="New password" htmlFor="new-password">
                      <input
                        id="new-password"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={inputClass}
                        autoComplete="new-password"
                      />
                    </Field>
                    <Field label="Confirm password" htmlFor="confirm-password">
                      <input
                        id="confirm-password"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={inputClass}
                        autoComplete="new-password"
                      />
                    </Field>
                    {passwordNote ? (
                      <Banner
                        tone={
                          passwordNote.toLowerCase().includes("updated") ? "ok" : "error"
                        }
                      >
                        {passwordNote}
                      </Banner>
                    ) : null}
                    <button
                      type="submit"
                      disabled={passwordPending}
                      className={cx(primaryButton, "border-0")}
                      style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${accent})` }}
                    >
                      {passwordPending ? "Updating…" : "Update password"}
                    </button>
                  </form>
                </div>
                <DeleteAccountZone />
              </div>
            ) : null}
          </div>
        </div>
      )}

      {hasAnyOccAccess({
        email: user.email,
        role: user.role,
        permissions: user.permissions,
      }) ? (
        <div className="mt-6">
          <OwnerCommandCenter />
        </div>
      ) : null}
    </div>
  );
}

function ActivityCard({
  title,
  empty,
  actionHref,
  actionLabel,
  children,
  count,
}: {
  title: string;
  empty: string;
  actionHref: string;
  actionLabel: string;
  children: ReactNode;
  count?: number;
}) {
  const showEmpty = typeof count === "number" ? count === 0 : false;

  return (
    <section className={cx(glass, "p-5")}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-white">{title}</h2>
        <Link href={actionHref} className="text-xs font-semibold hover:underline" style={{ color: accent }}>
          {actionLabel}
        </Link>
      </div>
      <ul className="mt-2">
        {showEmpty ? <li className="py-3 text-sm text-[#A1A1AA]">{empty}</li> : children}
      </ul>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-[0.16em] text-[#71717A] uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-[#E4E4E7]">{value}</dd>
    </div>
  );
}

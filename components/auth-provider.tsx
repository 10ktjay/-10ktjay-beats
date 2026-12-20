"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACCOUNT_TIERS,
  DEFAULT_NOTIFICATIONS,
  type AccountTierId,
  type DawOption,
  type HistoryEvent,
  type NotificationPrefs,
} from "@/lib/account-data";
import type { AuthUser, UpdateProfileInput } from "@/lib/auth-types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  fetchActivity,
  fetchProfile,
  insertActivity,
  prefsToEmailFlag,
  updateProfileRow,
  upsertProfile,
} from "@/lib/supabase/studio";
import { EmailConfirmRequiredError, formatAuthError } from "@/lib/auth/errors";
import { readAuthCallbackFromLocation, stripAuthParamsFromUrl } from "@/lib/auth/recovery";
import { cleanSocialUrl } from "@/lib/social-links";
import { createClientOrNull } from "@/utils/supabase/client";

export type { AuthUser, UpdateProfileInput };

type SignInInput = {
  artistName: string;
  email: string;
  password?: string;
  displayName?: string;
  daw?: DawOption | "";
  tier?: AccountTierId;
};

type AuthContextValue = {
  user: AuthUser | null;
  activityLog: HistoryEvent[];
  authOpen: boolean;
  supabaseReady: boolean;
  loading: boolean;
  /** True while the user arrived via a Supabase password-recovery link. */
  passwordRecovery: boolean;
  openAuth: (mode?: "signin" | "signup", tier?: AccountTierId) => void;
  closeAuth: () => void;
  authMode: "signin" | "signup";
  setAuthMode: (mode: "signin" | "signup") => void;
  signupTier: AccountTierId;
  setSignupTier: (tier: AccountTierId) => void;
  signIn: (input: SignInInput) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  setTier: (tier: AccountTierId) => Promise<{ stubCheckout: boolean }>;
  completePasswordRecovery: (password: string) => Promise<void>;
  justSignedUp: boolean;
  clearJustSignedUp: () => void;
  refreshStudioData: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}

function tierName(id: AccountTierId) {
  return ACCOUNT_TIERS.find((tier) => tier.id === id)?.name ?? id;
}

function stamp() {
  return new Date().toISOString();
}

function mockUser(input: SignInInput): AuthUser {
  const name = input.artistName.trim() || input.email.split("@")[0] || "Producer";
  const displayName = input.displayName?.trim() || name;
  return {
    displayName,
    artistName: name,
    firstName: "",
    lastName: "",
    bio: "",
    location: "",
    avatarUrl: null,
    socialInstagram: "",
    socialX: "",
    creatorRole: "",
    proSociety: "",
    ipiCae: "",
    daw: input.daw ?? "Avid Pro Tools",
    email: input.email.trim().toLowerCase(),
    tier: input.tier ?? "free",
    sinceYear: 2026,
    initial: displayName.slice(0, 1).toUpperCase(),
    notifications: { ...DEFAULT_NOTIFICATIONS },
    permissions: {},
    isBanned: false,
    role: "user",
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabaseReady = isSupabaseConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activityLog, setActivityLog] = useState<HistoryEvent[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [signupTier, setSignupTier] = useState<AccountTierId>("free");
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [loading, setLoading] = useState(supabaseReady);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  const pushLocalLog = useCallback((event: Omit<HistoryEvent, "id"> & { id?: string }) => {
    setActivityLog((prev) => [
      {
        id: event.id ?? `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: event.kind,
        title: event.title,
        detail: event.detail,
        at: event.at,
      },
      ...prev,
    ]);
  }, []);

  const refreshStudioData = useCallback(async () => {
    const client = createClientOrNull();
    if (!client || !user?.id) return;
    try {
      const remote = await fetchActivity(client, user.id);
      setActivityLog(remote);
    } catch {
      /* keep local log */
    }
  }, [user?.id]);

  useEffect(() => {
    const maybeClient = createClientOrNull();
    if (!maybeClient) {
      setLoading(false);
      return;
    }
    // Explicit type so nested async closures keep a non-null client.
    const supabase: SupabaseClient = maybeClient;

    let active = true;
    let recoveryMode = false;

    async function hydrate(userId: string, options?: { clearLoading?: boolean }) {
      const clearLoading = options?.clearLoading ?? true;
      try {
        const profile = await fetchProfile(supabase, userId);
        if (!active) return;
        if (profile) {
          if (profile.isBanned) {
            setUser(null);
            setActivityLog([]);
            setPasswordRecovery(false);
            recoveryMode = false;
            await supabase.auth.signOut().catch(() => undefined);
            return;
          }
          setUser(profile);
          const remote = await fetchActivity(supabase, userId);
          if (active) setActivityLog(remote);
        }
      } catch {
        /* mock / offline — recovery UI must not wait on profile */
      } finally {
        if (active && clearLoading) setLoading(false);
      }
    }

    function enterRecovery(userId?: string) {
      recoveryMode = true;
      setPasswordRecovery(true);
      setLoading(false);
      if (userId) void hydrate(userId, { clearLoading: false });
    }

    async function consumeAuthCallback() {
      const callback = readAuthCallbackFromLocation();
      if (callback.isRecovery) {
        recoveryMode = true;
      }

      if (callback.tokenHash && callback.type === "recovery") {
        const { data, error } = await supabase.auth.verifyOtp({
          type: "recovery",
          token_hash: callback.tokenHash,
        });
        if (error) {
          throw new Error(formatAuthError(error, "This password reset link is invalid or expired."));
        }
        if (data.session?.user) {
          if (callback.hasAuthParams) stripAuthParamsFromUrl("/account");
          enterRecovery(data.session.user.id);
          return data.session;
        }
      }

      // getSession awaits client initialize (PKCE/implicit URL detection).
      let {
        data: { session },
      } = await supabase.auth.getSession();

      // Fallback when initialize did not consume a lingering ?code=.
      if (!session && callback.code) {
        const exchanged = await supabase.auth.exchangeCodeForSession(callback.code);
        if (exchanged.error) {
          throw new Error(formatAuthError(exchanged.error, "This password reset link is invalid or expired."));
        }
        session = exchanged.data.session;
      }

      // PKCE recovery often lands as ?code= without type=recovery. Initialize
      // notifies PASSWORD_RECOVERY on a macrotask — wait one tick before treating
      // the session as a normal sign-in.
      if (callback.hasAuthParams && !recoveryMode) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 0);
        });
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 0);
        });
      }

      if (callback.hasAuthParams) stripAuthParamsFromUrl("/account");

      if (session?.user && (recoveryMode || callback.isRecovery)) {
        enterRecovery(session.user.id);
        return session;
      }

      return session;
    }

    void (async () => {
      try {
        const session = await consumeAuthCallback();
        if (!active) return;
        if (recoveryMode) return;
        if (session?.user) {
          await hydrate(session.user.id);
        } else if (active) {
          setLoading(false);
        }
      } catch (err) {
        console.error("[auth] callback / recovery bootstrap failed", err);
        if (active) {
          setPasswordRecovery(false);
          setLoading(false);
        }
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        enterRecovery(session?.user?.id);
        return;
      }

      if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        return;
      }

      if (!session?.user) {
        if (event === "SIGNED_OUT") {
          setUser(null);
          setPasswordRecovery(false);
          recoveryMode = false;
          setActivityLog([]);
        }
        if (active) setLoading(false);
        return;
      }

      // INITIAL_SESSION / SIGNED_IN after recovery bootstrap — keep recovery UI.
      if (recoveryMode) {
        enterRecovery(session.user.id);
        return;
      }

      void hydrate(session.user.id);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const openAuth = useCallback((mode: "signin" | "signup" = "signin", tier?: AccountTierId) => {
    setAuthMode(mode);
    if (tier) setSignupTier(tier);
    else if (mode === "signup") setSignupTier("free");
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => setAuthOpen(false), []);
  const clearJustSignedUp = useCallback(() => setJustSignedUp(false), []);

  const signIn = useCallback(
    async (input: SignInInput) => {
      const client = createClientOrNull();
      if (!client) {
        const next = mockUser(input);
        setUser(next);
        setAuthOpen(false);
        setJustSignedUp(true);
        pushLocalLog({
          kind: "account",
          title: `Account created · ${tierName(next.tier)}`,
          detail:
            next.tier === "free"
              ? "Free plan activated for Your studio tracking (local mock)"
              : `${tierName(next.tier)} selected — Stripe checkout stubbed; profile created locally`,
          at: stamp(),
        });
        return next;
      }

      const email = input.email.trim().toLowerCase();
      const password = input.password?.trim() ?? "";
      if (password.length < 6) {
        throw new Error("Password must be at least 6 characters.");
      }

      const displayName =
        input.displayName?.trim() || input.artistName.trim() || email.split("@")[0] || "Producer";
      const tier = input.tier ?? "free";
      const daw = input.daw || "Avid Pro Tools";

      if (authMode === "signup") {
        const emailRedirectTo =
          typeof window !== "undefined" ? `${window.location.origin}/account` : undefined;
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo,
            data: {
              display_name: displayName,
              membership_tier: "free",
              daw,
            },
          },
        });
        if (error) throw new Error(formatAuthError(error));

        const userId = data.user?.id;
        // Supabase often returns a user with empty identities when the email is already taken.
        if (data.user && (!data.user.identities || data.user.identities.length === 0)) {
          throw new Error("An account with this email already exists—try signing in.");
        }
        if (!userId) {
          throw new Error("Signup did not return a user. Try again or check your email for a confirmation link.");
        }

        // Email confirmation enabled: session is null until the user clicks the link.
        if (!data.session) {
          throw new EmailConfirmRequiredError(email);
        }

        let profile: AuthUser;
        try {
          profile = await upsertProfile(client, userId, {
            display_name: displayName,
            email,
            daw,
            membership_tier: "free",
            email_notifications: true,
          });
        } catch (profileErr) {
          // Auth succeeded — don't hide the real PostgREST/RLS message behind a generic auth failure.
          console.error("[auth] profile upsert after signup failed", profileErr);
          throw new Error(formatAuthError(profileErr, "Account created, but profile save failed. Try signing in."));
        }

        try {
          await insertActivity(client, userId, {
            kind: "account",
            title: `Account created · ${tierName("free")}`,
            detail:
              tier === "free"
                ? "Free plan activated for Your studio tracking"
                : `${tierName(tier)} selected — complete Stripe checkout to activate (starts on Free)`,
          });
        } catch {
          /* activity insert may be RLS-limited until policies allow */
        }

        setUser(profile);
        setAuthOpen(false);
        setJustSignedUp(true);
        const remote = await fetchActivity(client, userId).catch(() => [] as HistoryEvent[]);
        setActivityLog(remote);
        return profile;
      }

      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(formatAuthError(error));
      const userId = data.user?.id;
      if (!userId) throw new Error("Sign in failed.");

      let profile = await fetchProfile(client, userId);
      if (!profile) {
        try {
          profile = await upsertProfile(client, userId, {
            display_name: displayName,
            email,
            daw,
            membership_tier: "free",
            email_notifications: true,
          });
        } catch (profileErr) {
          throw new Error(formatAuthError(profileErr, "Signed in, but profile could not be loaded."));
        }
      }

      setUser(profile);
      setAuthOpen(false);
      const remote = await fetchActivity(client, userId).catch(() => [] as HistoryEvent[]);
      setActivityLog(remote);
      return profile;
    },
    [authMode, pushLocalLog, refreshStudioData],
  );

  const signOut = useCallback(async () => {
    const client = createClientOrNull();
    if (client) await client.auth.signOut();
    setUser(null);
    setPasswordRecovery(false);
    setJustSignedUp(false);
    setActivityLog([]);
  }, []);

  const completePasswordRecovery = useCallback(async (password: string) => {
    const client = createClientOrNull();
    if (!client) {
      throw new Error("Password reset needs Supabase Auth configured.");
    }
    const next = password.trim();
    if (next.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }
    const { error } = await client.auth.updateUser({ password: next });
    if (error) throw new Error(formatAuthError(error, "Could not update password."));

    setPasswordRecovery(false);

    const {
      data: { session },
    } = await client.auth.getSession();
    const userId = session?.user?.id;
    const email = session?.user?.email?.toLowerCase() ?? "";
    const displayName =
      (session?.user?.user_metadata?.display_name as string | undefined)?.trim() ||
      email.split("@")[0] ||
      "Producer";

    // Always leave the user signed in after a successful password update so
    // mobile does not bounce from the success state into Members Only.
    if (!userId) {
      setUser({
        displayName,
        artistName: displayName,
        daw: "Avid Pro Tools",
        email,
        tier: "free",
        sinceYear: new Date().getFullYear(),
        initial: displayName.slice(0, 1).toUpperCase(),
        notifications: { ...DEFAULT_NOTIFICATIONS },
        permissions: {},
        isBanned: false,
        role: "user",
      });
      return;
    }

    try {
      let profile = await fetchProfile(client, userId);
      if (!profile) {
        profile = await upsertProfile(client, userId, {
          display_name: displayName,
          email,
          daw: "Avid Pro Tools",
          membership_tier: "free",
          email_notifications: true,
        });
      }
      setUser(profile);
      const remote = await fetchActivity(client, userId).catch(() => [] as HistoryEvent[]);
      setActivityLog(remote);
      pushLocalLog({
        kind: "account",
        title: "Password updated",
        detail: "Password reset completed from recovery link",
        at: stamp(),
      });
    } catch (profileErr) {
      console.error("[auth] profile hydrate after password update failed", profileErr);
      setUser({
        id: userId,
        displayName,
        artistName: displayName,
        daw: "Avid Pro Tools",
        email,
        tier: "free",
        sinceYear: new Date().getFullYear(),
        initial: displayName.slice(0, 1).toUpperCase(),
        notifications: { ...DEFAULT_NOTIFICATIONS },
        permissions: {},
        isBanned: false,
        role: "user",
      });
    }
  }, [pushLocalLog]);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      const bits: string[] = [];
      if (input.displayName !== undefined) bits.push("display name");
      if (input.artistName !== undefined) bits.push("artist name");
      if (input.firstName !== undefined || input.lastName !== undefined) bits.push("legal name");
      if (input.bio !== undefined) bits.push("bio");
      if (input.location !== undefined) bits.push("location");
      if (input.socialInstagram !== undefined || input.socialX !== undefined) bits.push("socials");
      if (input.creatorRole !== undefined) bits.push("role");
      if (input.proSociety !== undefined || input.ipiCae !== undefined) bits.push("PRO / IPI");
      if (input.avatarUrl !== undefined) bits.push("avatar");
      if (input.daw !== undefined) bits.push(`DAW (${input.daw || "unset"})`);
      if (input.email !== undefined) bits.push("email");
      if (input.notifications) bits.push("notification prefs");

      const client = createClientOrNull();
      if (client && user?.id) {
        const nextNotifications = input.notifications
          ? { ...user.notifications, ...input.notifications }
          : user.notifications;
        const profile = await updateProfileRow(client, user.id, {
          display_name: input.displayName?.trim() || input.artistName?.trim() || user.displayName,
          email: input.email?.trim().toLowerCase() || user.email,
          daw: input.daw === undefined ? user.daw || "Avid Pro Tools" : input.daw || "Avid Pro Tools",
          email_notifications: prefsToEmailFlag(nextNotifications),
          ...(input.firstName !== undefined ? { first_name: input.firstName.trim() || null } : {}),
          ...(input.lastName !== undefined ? { last_name: input.lastName.trim() || null } : {}),
          ...(input.artistName !== undefined ? { artist_name: input.artistName.trim() || null } : {}),
          ...(input.bio !== undefined ? { bio: input.bio.trim() || null } : {}),
          ...(input.location !== undefined ? { location: input.location.trim() || null } : {}),
          ...(input.avatarUrl !== undefined ? { avatar_url: input.avatarUrl } : {}),
          ...(input.socialInstagram !== undefined
            ? { social_instagram: cleanSocialUrl(input.socialInstagram) || null }
            : {}),
          ...(input.socialX !== undefined ? { social_x: cleanSocialUrl(input.socialX) || null } : {}),
          ...(input.creatorRole !== undefined ? { creator_role: input.creatorRole || null } : {}),
          ...(input.proSociety !== undefined ? { pro_society: input.proSociety || null } : {}),
          ...(input.ipiCae !== undefined ? { ipi_cae: input.ipiCae.trim() || null } : {}),
        });
        setUser({
          ...profile,
          notifications: nextNotifications,
          artistName: input.artistName?.trim() || profile.artistName,
        });
        try {
          await insertActivity(client, user.id, {
            kind: "account",
            title: "Profile updated",
            detail: bits.length ? bits.join(" · ") : "Profile saved",
          });
          const remote = await fetchActivity(client, user.id);
          setActivityLog(remote);
        } catch {
          pushLocalLog({
            kind: "account",
            title: "Profile updated",
            detail: bits.length ? bits.join(" · ") : "Profile saved",
            at: stamp(),
          });
        }
        return;
      }

      setUser((prev) => {
        if (!prev) return prev;
        const displayName = input.displayName?.trim() || prev.displayName;
        const artistName = input.artistName?.trim() || prev.artistName;
        const email = input.email?.trim().toLowerCase() || prev.email;
        const daw = input.daw === undefined ? prev.daw : input.daw;
        const notifications = input.notifications
          ? { ...prev.notifications, ...input.notifications }
          : prev.notifications;
        return {
          ...prev,
          displayName,
          artistName,
          firstName: input.firstName !== undefined ? input.firstName.trim() : prev.firstName,
          lastName: input.lastName !== undefined ? input.lastName.trim() : prev.lastName,
          bio: input.bio !== undefined ? input.bio.trim() : prev.bio,
          location: input.location !== undefined ? input.location.trim() : prev.location,
          avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : prev.avatarUrl,
          socialInstagram:
            input.socialInstagram !== undefined
              ? cleanSocialUrl(input.socialInstagram)
              : prev.socialInstagram,
          socialX: input.socialX !== undefined ? cleanSocialUrl(input.socialX) : prev.socialX,
          creatorRole: input.creatorRole !== undefined ? input.creatorRole : prev.creatorRole,
          proSociety: input.proSociety !== undefined ? input.proSociety : prev.proSociety,
          ipiCae: input.ipiCae !== undefined ? input.ipiCae.trim() : prev.ipiCae,
          email,
          daw,
          notifications,
          initial: displayName.slice(0, 1).toUpperCase(),
        };
      });
      pushLocalLog({
        kind: "account",
        title: "Profile updated",
        detail: bits.length ? bits.join(" · ") : "Profile saved",
        at: stamp(),
      });
    },
    [pushLocalLog, user],
  );

  const setTier = useCallback(
    async (tier: AccountTierId) => {
      const previous = user?.tier ?? "free";
      // Paid tiers go through /api/account/membership (service role / Stripe only) — never client RLS write.
      const response = await fetch("/api/account/membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        stubbed?: boolean;
      } | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "Could not update membership.");
      }

      const stubCheckout = Boolean(data.stubbed);
      setUser((prev) => (prev ? { ...prev, tier } : prev));

      const client = createClientOrNull();
      if (client && user?.id) {
        try {
          await insertActivity(client, user.id, {
            kind: "account",
            title: previous === tier ? "Tier confirmed" : "Tier changed",
            detail: `${tierName(previous)} → ${tierName(tier)}${
              stubCheckout ? " · Stripe checkout stubbed" : ""
            }`,
          });
          const remote = await fetchActivity(client, user.id);
          setActivityLog(remote);
        } catch {
          pushLocalLog({
            kind: "account",
            title: previous === tier ? "Tier confirmed" : "Tier changed",
            detail: `${tierName(previous)} → ${tierName(tier)}`,
            at: stamp(),
          });
        }
      } else {
        pushLocalLog({
          kind: "account",
          title: previous === tier ? "Tier confirmed" : "Tier changed",
          detail: `${tierName(previous)} → ${tierName(tier)}${
            stubCheckout ? " · Stripe checkout stubbed" : ""
          }`,
          at: stamp(),
        });
      }
      return { stubCheckout };
    },
    [pushLocalLog, user],
  );

  const value = useMemo(
    () => ({
      user,
      activityLog,
      authOpen,
      supabaseReady,
      loading,
      passwordRecovery,
      openAuth,
      closeAuth,
      authMode,
      setAuthMode,
      signupTier,
      setSignupTier,
      signIn,
      signOut,
      updateProfile,
      setTier,
      completePasswordRecovery,
      justSignedUp,
      clearJustSignedUp,
      refreshStudioData,
    }),
    [
      user,
      activityLog,
      authOpen,
      supabaseReady,
      loading,
      passwordRecovery,
      openAuth,
      closeAuth,
      authMode,
      signupTier,
      signIn,
      signOut,
      updateProfile,
      setTier,
      completePasswordRecovery,
      justSignedUp,
      clearJustSignedUp,
      refreshStudioData,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

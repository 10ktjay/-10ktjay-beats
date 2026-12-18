"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ACCOUNT_TIERS,
  DEFAULT_NOTIFICATIONS,
  type AccountTierId,
  type DawOption,
  type HistoryEvent,
  type NotificationPrefs,
} from "@/lib/account-data";

export type AuthUser = {
  displayName: string;
  artistName: string;
  daw: DawOption | "";
  email: string;
  tier: AccountTierId;
  sinceYear: number;
  initial: string;
  notifications: NotificationPrefs;
};

type SignInInput = {
  artistName: string;
  email: string;
  displayName?: string;
  daw?: DawOption | "";
  tier?: AccountTierId;
};

type UpdateProfileInput = {
  displayName?: string;
  artistName?: string;
  daw?: DawOption | "";
  email?: string;
  notifications?: Partial<NotificationPrefs>;
};

type AuthContextValue = {
  user: AuthUser | null;
  activityLog: HistoryEvent[];
  authOpen: boolean;
  openAuth: (mode?: "signin" | "signup", tier?: AccountTierId) => void;
  closeAuth: () => void;
  authMode: "signin" | "signup";
  setAuthMode: (mode: "signin" | "signup") => void;
  signupTier: AccountTierId;
  setSignupTier: (tier: AccountTierId) => void;
  signIn: (input: SignInInput) => AuthUser;
  signOut: () => void;
  updateProfile: (input: UpdateProfileInput) => void;
  setTier: (tier: AccountTierId) => { stubCheckout: boolean };
  justSignedUp: boolean;
  clearJustSignedUp: () => void;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activityLog, setActivityLog] = useState<HistoryEvent[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [signupTier, setSignupTier] = useState<AccountTierId>("free");
  const [justSignedUp, setJustSignedUp] = useState(false);

  const pushLog = useCallback((event: Omit<HistoryEvent, "id"> & { id?: string }) => {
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

  const openAuth = useCallback((mode: "signin" | "signup" = "signin", tier?: AccountTierId) => {
    setAuthMode(mode);
    if (tier) setSignupTier(tier);
    else if (mode === "signup") setSignupTier("free");
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => setAuthOpen(false), []);

  const clearJustSignedUp = useCallback(() => setJustSignedUp(false), []);

  const signIn = useCallback(
    (input: SignInInput) => {
      const name = input.artistName.trim() || input.email.split("@")[0] || "Producer";
      const displayName = input.displayName?.trim() || name;
      const tier = input.tier ?? "free";
      const next: AuthUser = {
        displayName,
        artistName: name,
        daw: input.daw ?? "",
        email: input.email.trim().toLowerCase(),
        tier,
        sinceYear: 2026,
        initial: displayName.slice(0, 1).toUpperCase(),
        notifications: { ...DEFAULT_NOTIFICATIONS },
      };
      setUser(next);
      setAuthOpen(false);
      setJustSignedUp(true);
      pushLog({
        kind: "account",
        title: `Account created · ${tierName(tier)}`,
        detail:
          tier === "free"
            ? "Free plan activated for Your studio tracking"
            : `${tierName(tier)} selected — Stripe checkout stubbed; profile created`,
        at: stamp(),
      });
      return next;
    },
    [pushLog, signupTier],
  );

  const signOut = useCallback(() => {
    setUser(null);
    setJustSignedUp(false);
  }, []);

  const updateProfile = useCallback(
    (input: UpdateProfileInput) => {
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
          email,
          daw,
          notifications,
          initial: displayName.slice(0, 1).toUpperCase(),
        };
      });
      const bits: string[] = [];
      if (input.displayName !== undefined) bits.push("display name");
      if (input.artistName !== undefined) bits.push("artist name");
      if (input.daw !== undefined) bits.push(`DAW (${input.daw || "unset"})`);
      if (input.email !== undefined) bits.push("email");
      if (input.notifications) bits.push("notification prefs");
      pushLog({
        kind: "account",
        title: "Profile updated",
        detail: bits.length ? bits.join(" · ") : "Profile saved",
        at: stamp(),
      });
    },
    [pushLog],
  );

  const setTier = useCallback(
    (tier: AccountTierId) => {
      const previous = user?.tier ?? "free";
      setUser((prev) => (prev ? { ...prev, tier } : prev));
      const stubCheckout = tier !== "free";
      pushLog({
        kind: "account",
        title: previous === tier ? "Tier confirmed" : "Tier changed",
        detail: `${tierName(previous)} → ${tierName(tier)}${
          stubCheckout ? " · Stripe checkout stubbed (connect keys in .env.example)" : ""
        }`,
        at: stamp(),
      });
      return { stubCheckout };
    },
    [pushLog, user?.tier],
  );

  const value = useMemo(
    () => ({
      user,
      activityLog,
      authOpen,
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
      justSignedUp,
      clearJustSignedUp,
    }),
    [
      user,
      activityLog,
      authOpen,
      openAuth,
      closeAuth,
      authMode,
      signupTier,
      signIn,
      signOut,
      updateProfile,
      setTier,
      justSignedUp,
      clearJustSignedUp,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

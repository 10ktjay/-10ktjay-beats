import type { AccountTierId, DawOption, NotificationPrefs } from "@/lib/account-data";
import type { PermissionsMap } from "@/lib/auth/permissions";
import type { CreatorRole, ProSociety } from "@/lib/social-links";

export type AuthUser = {
  id?: string;
  displayName: string;
  artistName: string;
  firstName?: string;
  lastName?: string;
  bio?: string;
  location?: string;
  avatarUrl?: string | null;
  socialInstagram?: string;
  socialX?: string;
  creatorRole?: CreatorRole;
  proSociety?: ProSociety;
  ipiCae?: string;
  daw: DawOption | "";
  email: string;
  tier: AccountTierId;
  sinceYear: number;
  initial: string;
  notifications: NotificationPrefs;
  permissions?: PermissionsMap;
  isBanned?: boolean;
  bannedReason?: string | null;
  role?: string;
};

export type UpdateProfileInput = {
  displayName?: string;
  artistName?: string;
  firstName?: string;
  lastName?: string;
  bio?: string;
  location?: string;
  avatarUrl?: string | null;
  socialInstagram?: string;
  socialX?: string;
  creatorRole?: CreatorRole;
  proSociety?: ProSociety;
  ipiCae?: string;
  daw?: DawOption | "";
  email?: string;
  notifications?: Partial<NotificationPrefs>;
};

import type { AccountTierId, DawOption, NotificationPrefs } from "@/lib/account-data";
import type { PermissionsMap } from "@/lib/auth/permissions";

export type AuthUser = {
  id?: string;
  displayName: string;
  artistName: string;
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

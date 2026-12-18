import type { AccountTierId, DawOption, NotificationPrefs } from "@/lib/account-data";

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
};

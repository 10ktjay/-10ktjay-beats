/** OCC + Admin permission keys (profiles.permissions jsonb). */
export const PERMISSION_KEYS = [
  "pricing_view",
  "pricing_edit",
  "beats_view",
  "beats_edit",
  "promos_orders",
  "media_previews",
  "homepage",
  "faq",
  "newsletter",
  "legal_email",
  "moderation_users",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export type PermissionsMap = Partial<Record<PermissionKey, boolean>>;

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  pricing_view: "Master Sale & Pricing · View",
  pricing_edit: "Master Sale & Pricing · Edit",
  beats_view: "Beats / Vault Upload · View",
  beats_edit: "Beats / Vault Upload · Edit",
  promos_orders: "Promos & Orders",
  media_previews: "Media Previews",
  homepage: "Homepage",
  faq: "FAQ",
  newsletter: "Newsletter",
  legal_email: "Legal & Email",
  moderation_users: "Moderation & Users",
};

/** Checklist groups for Team & Permissions UI. */
export const PERMISSION_CHECKLIST: Array<{
  id: string;
  label: string;
  keys: PermissionKey[];
}> = [
  {
    id: "pricing",
    label: "Master Sale & Pricing",
    keys: ["pricing_view", "pricing_edit"],
  },
  {
    id: "beats",
    label: "Beats / Vault Upload",
    keys: ["beats_view", "beats_edit"],
  },
  { id: "promos", label: "Promos & Orders", keys: ["promos_orders"] },
  { id: "media", label: "Media Previews", keys: ["media_previews"] },
  { id: "homepage", label: "Homepage", keys: ["homepage"] },
  { id: "faq", label: "FAQ", keys: ["faq"] },
  { id: "newsletter", label: "Newsletter", keys: ["newsletter"] },
  { id: "legal", label: "Legal & Email", keys: ["legal_email"] },
  { id: "moderation", label: "Moderation & Users", keys: ["moderation_users"] },
];

/** Map legacy keys (pre–Owner RBAC) onto the current set when reading jsonb. */
const LEGACY_PERMISSION_ALIASES: Record<string, PermissionKey[]> = {
  manage_users: ["moderation_users"],
  manage_memberships: ["moderation_users"],
  manage_uploads: ["beats_view", "beats_edit"],
  live_react_studio: ["moderation_users"],
  manage_reactions: ["moderation_users"],
  manage_qa: ["moderation_users"],
  manage_stories: ["moderation_users"],
};

export type ProfileRole = "owner" | "admin" | "user";

export function normalizeRole(value: string | null | undefined): ProfileRole {
  const role = (value ?? "").trim().toLowerCase();
  if (role === "owner" || role === "admin") return role;
  return "user";
}

/**
 * Owner UI and API checks use `profiles.role` only.
 * The Auth JWT email is checked server-side in `require-admin` (see `lib/auth/master-owner.ts`).
 * Do not treat `profiles.email` as an owner credential — that column is editable by the signed-in user.
 */
export function isOwnerAccount(input: { email?: string | null; role?: string | null }) {
  return normalizeRole(input.role) === "owner";
}

/** Site background-audio controls are limited to admin and owner roles. */
export function isAdminOrOwner(input: { role?: string | null }) {
  const role = normalizeRole(input.role);
  return role === "owner" || role === "admin";
}

export type AccessInput = {
  email?: string | null;
  role?: string | null;
  permissions?: PermissionsMap | null;
};

export function normalizePermissions(value: unknown): PermissionsMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: PermissionsMap = {};
  const record = value as Record<string, unknown>;
  for (const key of PERMISSION_KEYS) {
    if (record[key] === true) out[key] = true;
  }
  for (const [legacy, mapped] of Object.entries(LEGACY_PERMISSION_ALIASES)) {
    if (record[legacy] === true) {
      for (const key of mapped) out[key] = true;
    }
  }
  return out;
}

/** Serialize only current keys (drops legacy aliases) for DB writes. */
export function serializePermissions(map: PermissionsMap | null | undefined): Record<PermissionKey, boolean> {
  const out = {} as Record<PermissionKey, boolean>;
  for (const key of PERMISSION_KEYS) {
    out[key] = Boolean(map?.[key]);
  }
  return out;
}

export function allPermissionsEnabled(): PermissionsMap {
  const out: PermissionsMap = {};
  for (const key of PERMISSION_KEYS) out[key] = true;
  return out;
}

export function hasPermission(input: AccessInput, key: PermissionKey) {
  if (isOwnerAccount(input)) return true;
  return Boolean(input.permissions?.[key]);
}

export function hasAnyAdminAccess(input: AccessInput) {
  if (isOwnerAccount(input)) return true;
  if (normalizeRole(input.role) === "admin") return true;
  return PERMISSION_KEYS.some((key) => Boolean(input.permissions?.[key]));
}

/** True when the account may open Owner Command Center (any OCC section). */
export function hasAnyOccAccess(input: AccessInput) {
  if (isOwnerAccount(input)) return true;
  return (
    hasPermission(input, "pricing_view") ||
    hasPermission(input, "pricing_edit") ||
    hasPermission(input, "beats_view") ||
    hasPermission(input, "beats_edit") ||
    hasPermission(input, "promos_orders") ||
    hasPermission(input, "media_previews") ||
    hasPermission(input, "homepage") ||
    hasPermission(input, "faq") ||
    hasPermission(input, "newsletter") ||
    hasPermission(input, "legal_email")
  );
}

export type OccTabId =
  | "pricing"
  | "beats"
  | "media"
  | "homepage"
  | "faq"
  | "ops"
  | "newsletter"
  | "legal"
  | "team"
  | "assistant"
  | "audit";

export function canAccessOccTab(input: AccessInput, tab: OccTabId) {
  if (isOwnerAccount(input)) return true;
  switch (tab) {
    case "team":
    case "assistant":
    case "audit":
      return false;
    case "pricing":
      return hasPermission(input, "pricing_view") || hasPermission(input, "pricing_edit");
    case "beats":
      return hasPermission(input, "beats_view") || hasPermission(input, "beats_edit");
    case "media":
      return hasPermission(input, "media_previews");
    case "homepage":
      return hasPermission(input, "homepage");
    case "faq":
      return hasPermission(input, "faq");
    case "ops":
      return hasPermission(input, "promos_orders");
    case "newsletter":
      return hasPermission(input, "newsletter");
    case "legal":
      return hasPermission(input, "legal_email");
    default:
      return false;
  }
}

export function canEditOccTab(input: AccessInput, tab: Exclude<OccTabId, "team" | "assistant" | "audit">) {
  if (isOwnerAccount(input)) return true;
  switch (tab) {
    case "pricing":
      return hasPermission(input, "pricing_edit");
    case "beats":
      return hasPermission(input, "beats_edit");
    case "media":
      return hasPermission(input, "media_previews");
    case "homepage":
      return hasPermission(input, "homepage");
    case "faq":
      return hasPermission(input, "faq");
    case "ops":
      return hasPermission(input, "promos_orders");
    case "newsletter":
      return hasPermission(input, "newsletter");
    case "legal":
      return hasPermission(input, "legal_email");
    default:
      return false;
  }
}

export type AdminTabAccess =
  | "users"
  | "uploads"
  | "qa"
  | "stories"
  | "live"
  | "submissions"
  | "bookings"
  | "team";

export function canAccessAdminTab(input: AccessInput, tab: AdminTabAccess) {
  if (isOwnerAccount(input)) return true;
  switch (tab) {
    case "team":
      return false;
    case "users":
      return hasPermission(input, "moderation_users");
    case "uploads":
      return hasPermission(input, "beats_view") || hasPermission(input, "beats_edit");
    case "bookings":
      return hasPermission(input, "promos_orders");
    case "qa":
    case "stories":
    case "live":
    case "submissions":
      return hasPermission(input, "moderation_users") || normalizeRole(input.role) === "admin";
    default:
      return false;
  }
}

/** Hide / Delete / visibility on hub submissions (/react map). */
export function canModerateHubSubmissions(input: AccessInput) {
  if (isOwnerAccount(input)) return true;
  if (normalizeRole(input.role) === "admin") return true;
  return hasPermission(input, "moderation_users");
}

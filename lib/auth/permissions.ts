export const MASTER_OWNER_EMAIL = "toryg54@gmail.com";

export const PERMISSION_KEYS = [
  "manage_users",
  "manage_memberships",
  "manage_uploads",
  "live_react_studio",
  "manage_reactions",
  "manage_qa",
  "manage_stories",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export type PermissionsMap = Partial<Record<PermissionKey, boolean>>;

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  manage_users: "Manage users",
  manage_memberships: "Manage memberships",
  manage_uploads: "Manage uploads",
  live_react_studio: "Live Reaction Desk",
  manage_reactions: "Manage reactions",
  manage_qa: "Moderate Q&A",
  manage_stories: "Moderate stories",
};

export function isMasterOwner(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase() === MASTER_OWNER_EMAIL;
}

/** Master Owner email or profiles.role === 'owner'. */
export function isOwnerAccount(input: { email?: string | null; role?: string | null }) {
  if (isMasterOwner(input.email)) return true;
  return (input.role ?? "").trim().toLowerCase() === "owner";
}

export function normalizePermissions(value: unknown): PermissionsMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: PermissionsMap = {};
  const record = value as Record<string, unknown>;
  for (const key of PERMISSION_KEYS) {
    if (record[key] === true) out[key] = true;
  }
  return out;
}

export function hasPermission(
  input: { email?: string | null; permissions?: PermissionsMap | null },
  key: PermissionKey,
) {
  if (isMasterOwner(input.email)) return true;
  return Boolean(input.permissions?.[key]);
}

export function hasAnyAdminAccess(input: {
  email?: string | null;
  permissions?: PermissionsMap | null;
}) {
  if (isMasterOwner(input.email)) return true;
  return PERMISSION_KEYS.some((key) => Boolean(input.permissions?.[key]));
}

export function canAccessAdminTab(
  input: { email?: string | null; permissions?: PermissionsMap | null },
  tab: "users" | "uploads" | "qa" | "stories" | "live" | "submissions" | "bookings",
) {
  if (isMasterOwner(input.email)) return true;
  switch (tab) {
    case "users":
      return hasPermission(input, "manage_users") || hasPermission(input, "manage_memberships");
    case "uploads":
      return hasPermission(input, "manage_uploads");
    case "bookings":
      return hasPermission(input, "manage_uploads") || hasPermission(input, "manage_users");
    case "qa":
      return hasPermission(input, "manage_qa");
    case "stories":
      return hasPermission(input, "manage_stories");
    case "live":
      return (
        hasPermission(input, "live_react_studio") ||
        hasPermission(input, "manage_reactions") ||
        hasPermission(input, "manage_qa") ||
        hasPermission(input, "manage_stories")
      );
    case "submissions":
      return (
        hasPermission(input, "live_react_studio") ||
        hasPermission(input, "manage_reactions") ||
        hasPermission(input, "manage_qa") ||
        hasPermission(input, "manage_stories")
      );
    default:
      return false;
  }
}

import type { PermissionKey } from "@/lib/auth/permissions";
import type { StudioConfig } from "@/lib/studio/config";

/** Any one listed permission may edit the section. ownerNotifyEmail is owner-only. */
export const CONFIG_ACCESS: Record<keyof StudioConfig, PermissionKey[]> = {
  addons: ["pricing_edit"],
  intros: ["pricing_edit", "homepage"],
  checklists: ["pricing_edit", "homepage"],
  announcement: ["promos_orders", "homepage"],
  heroCallout: ["promos_orders", "homepage"],
  allowAllCategoryPromos: ["promos_orders"],
  podcastSamples: ["media_previews", "pricing_edit"],
  contactEmail: ["legal_email", "homepage"],
  supportEmail: ["legal_email", "homepage"],
  socials: ["homepage"],
  policy: ["legal_email"],
  defaultMeetingLinks: ["promos_orders"],
  ownerNotifyEmail: [],
};

export const STUDIO_ADMIN_PERMISSIONS: PermissionKey[] = [
  "pricing_view",
  "pricing_edit",
  "promos_orders",
  "media_previews",
  "homepage",
  "faq",
  "legal_email",
  "moderation_users",
];

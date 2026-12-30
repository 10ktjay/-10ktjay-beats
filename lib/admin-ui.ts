/** Shared Admin Control Center dark-glass tokens (match /account WEB-6). */
export const ADMIN_ACCENT = "#E11D2E";
export const ADMIN_GLASS =
  "rounded-2xl border border-white/[0.08] bg-white/[0.03] shadow-[0_0_40px_rgba(0,0,0,0.35)] backdrop-blur-xl";

export const ADMIN_TABS = [
  { id: "overview", label: "Overview" },
  { id: "moderation", label: "Moderation" },
  { id: "orders", label: "Orders & Bookings" },
  { id: "studio", label: "Studio Booking" },
  { id: "users", label: "Users" },
  { id: "catalog", label: "Catalog / Content" },
  { id: "owner", label: "Owner Command Center" },
  { id: "team", label: "Team & Permissions" },
] as const;

export type AdminTabId = (typeof ADMIN_TABS)[number]["id"];

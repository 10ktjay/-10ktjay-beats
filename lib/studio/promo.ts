import { lookupValidStudioPromo } from "@/lib/studio-promo";
import type { StudioConfig } from "@/lib/studio/config";

/** Codes scoped to Packages work on bookings. Store-wide codes need the owner's opt-in. */
export async function lookupBookingPromo(code: string, config: StudioConfig) {
  const found = await lookupValidStudioPromo(code, { categories: ["packages"] });
  if (!found) return null;
  if (found.row.applies_to.includes("packages")) return found;
  return config.allowAllCategoryPromos ? found : null;
}

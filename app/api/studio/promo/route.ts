import { enforceRateLimit } from "@/lib/rate-limit";
import { lookupBookingPromo } from "@/lib/studio/promo";
import { readBody, text } from "@/lib/studio/route";
import { fail, loadStudioConfig, ok } from "@/lib/studio/server-config";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "studio-promo", 15, 10 * 60 * 1000);
  if (limited) return limited;
  const code = text((await readBody(request)).code, 60);
  if (!code) return fail("Enter a promo code.");
  const found = await lookupBookingPromo(code, await loadStudioConfig());
  if (!found) return fail("That promo code is invalid, expired, or not valid for studio bookings.", 404);
  return ok({ promo: { ...found.promo, promotionCodeId: "" } });
}

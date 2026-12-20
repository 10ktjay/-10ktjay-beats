import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { isStripeConfigured } from "@/lib/stripe";
import { createClientOrNull } from "@/utils/supabase/server";
import type { AccountTierId } from "@/lib/account-data";

const TIERS = new Set<AccountTierId>(["free", "insider", "vip"]);

/**
 * Membership tier writes are server-gated.
 * - Paid tiers: Stripe webhook only when Stripe is configured.
 * - Dev stub: when Stripe is missing, allow authenticated service-role update.
 * - Free: always allowed for the signed-in user via service role (avoids privileged-column RLS).
 */
export async function POST(request: Request) {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return Response.json({ ok: false, error: "Auth is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { tier?: string } | null;
  const tier = (body?.tier ?? "").trim() as AccountTierId;
  if (!TIERS.has(tier)) {
    return Response.json({ ok: false, error: "Invalid membership tier." }, { status: 400 });
  }

  if (tier !== "free" && isStripeConfigured()) {
    return Response.json(
      {
        ok: false,
        error: "Paid memberships must complete Stripe checkout. Tier cannot be set from the client.",
      },
      { status: 403 },
    );
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot update membership." },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });
  }

  const { error } = await admin
    .from("profiles")
    .update({
      membership_tier: tier,
      updated_at: new Date().toISOString(),
      ...(tier === "free"
        ? { stripe_subscription_id: null }
        : {}),
    })
    .eq("id", user.id);

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }

  return Response.json({
    ok: true,
    tier,
    stubbed: tier !== "free" && !isStripeConfigured(),
  });
}

import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, isStripeConfigured } from "@/lib/stripe";

export async function POST(request: Request) {
  const auth = await requireAdminSession("manage_memberships");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as { userId?: string } | null;
  const userId = body?.userId?.trim();
  if (!userId) return Response.json({ ok: false, error: "userId required." }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id,stripe_subscription_id,membership_tier")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    return Response.json({ ok: false, error: profileError?.message ?? "User not found." }, { status: 404 });
  }

  let stripeNote = "No Stripe subscription id on profile.";
  const subscriptionId = profile.stripe_subscription_id?.trim();
  if (subscriptionId && isStripeConfigured()) {
    const stripe = getStripe();
    if (stripe) {
      try {
        await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
        stripeNote = "Stripe subscription set to cancel at period end.";
      } catch (err) {
        stripeNote = err instanceof Error ? err.message : "Stripe cancel failed.";
      }
    }
  }

  const { error } = await admin
    .from("profiles")
    .update({
      membership_tier: "free",
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  return Response.json({
    ok: true,
    message: `Membership set to free. ${stripeNote}`,
  });
}

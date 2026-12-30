import { isOwnerAccount } from "@/lib/auth/permissions";
import { isMasterOwnerEmail } from "@/lib/auth/master-owner";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    confirmation?: string;
    email?: string;
  } | null;

  const confirmation = (body?.confirmation ?? "").trim();
  if (confirmation !== "DELETE") {
    return Response.json(
      { ok: false, error: 'Type DELETE exactly to confirm permanent deletion.' },
      { status: 400 },
    );
  }

  const supabase = await createClientOrNull();
  if (!supabase) {
    return Response.json({ ok: false, error: "Auth is not configured." }, { status: 503 });
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return Response.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  const email = (user.email ?? "").trim().toLowerCase();
  const confirmEmail = (body?.email ?? "").trim().toLowerCase();
  if (confirmEmail && confirmEmail !== email) {
    return Response.json(
      { ok: false, error: "Email confirmation does not match this account." },
      { status: 400 },
    );
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      {
        ok: false,
        error: "Account deletion is temporarily unavailable (server admin key missing).",
      },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id,email,role,stripe_customer_id,stripe_subscription_id,membership_tier")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role ?? null;

  if (isMasterOwnerEmail(email) || isOwnerAccount({ role })) {
    return Response.json(
      {
        ok: false,
        error:
          "The studio owner account cannot be deleted from Settings. Contact support if you need help.",
      },
      { status: 403 },
    );
  }

  const notes: string[] = [];

  // Cancel active Stripe membership so billing stops after deletion.
  const subscriptionId = profile?.stripe_subscription_id?.trim() || "";
  const customerId = profile?.stripe_customer_id?.trim() || "";
  if (isStripeConfigured()) {
    const stripe = getStripe();
    if (stripe) {
      try {
        if (subscriptionId) {
          try {
            await stripe.subscriptions.cancel(subscriptionId);
            notes.push("Stripe subscription canceled.");
          } catch (err) {
            const message = err instanceof Error ? err.message : "Stripe cancel failed.";
            // Already canceled / missing is fine — keep deleting the account.
            if (!/no such subscription|already been canceled/i.test(message)) {
              console.error("[account:delete] stripe subscription cancel", message);
              notes.push(`Stripe subscription: ${message}`);
            } else {
              notes.push("Stripe subscription already inactive.");
            }
          }
        } else if (customerId) {
          const subs = await stripe.subscriptions.list({
            customer: customerId,
            status: "active",
            limit: 10,
          });
          for (const sub of subs.data) {
            await stripe.subscriptions.cancel(sub.id);
          }
          if (subs.data.length) notes.push(`Canceled ${subs.data.length} active Stripe subscription(s).`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Stripe cleanup failed.";
        console.error("[account:delete] stripe", message);
        notes.push(message);
      }
    }
  }

  const deletedLabel = `deleted-user-${user.id.slice(0, 8)}`;
  const anonymizedEmail = `deleted+${user.id.replace(/-/g, "").slice(0, 18)}@deleted.local`;

  // Soft-anonymize profile PII before auth delete (orders/bookings may keep user_id → null via FK).
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      display_name: "Deleted user",
      email: anonymizedEmail,
      daw: null,
      membership_tier: "free",
      email_notifications: false,
      permissions: {},
      role: "user",
      stripe_customer_id: null,
      stripe_subscription_id: null,
      is_banned: false,
      banned_reason: null,
      first_name: null,
      last_name: null,
      artist_name: null,
      bio: null,
      location: null,
      avatar_url: null,
      social_instagram: null,
      social_x: null,
      creator_role: null,
      pro_society: null,
      ipi_cae: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (profileError) {
    console.error("[account:delete] profile anonymize", profileError.message);
    notes.push(`Profile anonymize: ${profileError.message}`);
  } else {
    notes.push("Profile anonymized.");
  }

  // Best-effort personal data cleanup (ignore missing tables / RLS).
  try {
    const { data: podcastBookings } = await admin
      .from("bookings")
      .select("id")
      .eq("user_id", user.id)
      .like("package_id", "podcast-%");
    const ids = (podcastBookings ?? []).map((row) => String(row.id));
    if (ids.length) {
      await admin.from("podcast_booking_details").update({ extra_link: null }).in("booking_id", ids);
    }
  } catch {
    /* table may not exist */
  }
  // Signed agreement acceptances stay as the studio's contract record.
  await Promise.allSettled([
    admin.from("studio_client_prefs").delete().eq("user_id", user.id),
    admin
      .from("studio_orders")
      .update({
        client_name: deletedLabel,
        client_email: anonymizedEmail,
        meeting_note: null,
        token_nonce: crypto.randomUUID(),
      })
      .eq("user_id", user.id),
  ]);
  await Promise.allSettled([
    admin.from("activity").delete().eq("user_id", user.id),
    admin
      .from("bookings")
      .update({
        client_name: deletedLabel,
        client_email: anonymizedEmail,
        stems_url: null,
        reference_url: null,
        mix_notes: null,
        editing_notes: null,
      })
      .eq("user_id", user.id),
    admin
      .from("reactions")
      .update({
        artist_name: "Deleted user",
        social_handle: null,
        bio: null,
        consent_public: false,
      })
      .eq("user_id", user.id),
  ]);

  const { error: deleteAuthError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteAuthError) {
    console.error("[account:delete] auth.admin.deleteUser", deleteAuthError.message);
    return Response.json(
      {
        ok: false,
        error: deleteAuthError.message || "Could not delete the auth user.",
        notes,
      },
      { status: 500 },
    );
  }
  notes.push("Auth user deleted.");

  // Clear this browser's session cookies after the auth user is gone.
  await supabase.auth.signOut().catch(() => undefined);

  return Response.json({
    ok: true,
    message: "Your account has been permanently deleted.",
    notes,
  });
}

import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import {
  ensureCmsSeeded,
  loadFaqs,
  loadPackages,
  loadPromos,
  loadSections,
  loadSettings,
} from "@/lib/owner-cms-server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  try {
    await ensureCmsSeeded(admin);
  } catch (err) {
    console.info("[owner:cms] seed", err instanceof Error ? err.message : err);
  }

  try {
    const [packages, settings, sections, faqs, promos] = await Promise.all([
      loadPackages(admin, false),
      loadSettings(admin),
      loadSections(admin),
      loadFaqs(admin, false),
      loadPromos(admin),
    ]);

    const { data: bookings } = await admin
      .from("bookings")
      .select(
        "id,client_name,email,project_title,package_name,status,rush,payment,quoted_price_cents,due_today_cents,created_at,attestation_hash,reference_url,mix_notes,editing_notes",
      )
      .order("created_at", { ascending: false })
      .limit(40);

    const { data: orders } = await admin
      .from("orders")
      .select("id,order_number,items,total_amount,status,created_at,user_id")
      .order("created_at", { ascending: false })
      .limit(40);

    const { data: beats } = await admin
      .from("beats")
      .select(
        "id,title,genre,bpm,key,price_basic,price_premium,price_exclusive,is_published,sort_order,is_featured,created_at",
      )
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(60);

    return Response.json({
      ok: true,
      packages,
      settings,
      sections,
      faqs,
      promos,
      bookings: bookings ?? [],
      orders: orders ?? [],
      beats: beats ?? [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load owner CMS.";
    console.error("[owner:cms]", message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

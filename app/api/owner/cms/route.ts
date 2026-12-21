import { requireAnyPermission } from "@/lib/auth/require-admin";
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
  const auth = await requireAnyPermission(["pricing_view","pricing_edit","beats_view","beats_edit","promos_orders","media_previews","homepage","faq","newsletter","legal_email"]);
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

    const { data: uploads } = await admin
      .from("uploads")
      .select("id,kind,title,status,metadata,created_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(200);

    const uploadRows = uploads ?? [];
    const saleCatalog = {
      packages: packages.map((pkg) => ({
        id: pkg.id,
        title: pkg.name,
        price: pkg.price,
        active: pkg.is_active,
      })),
      beats: [
        ...uploadRows
          .filter((row) => row.kind === "beat")
          .map((row) => {
            const meta =
              row.metadata && typeof row.metadata === "object"
                ? (row.metadata as Record<string, unknown>)
                : {};
            return {
              id: `upload-${row.id}`,
              title: String(row.title || "Untitled"),
              price: Number(meta.price_basic) || null,
              active: row.status === "published",
            };
          }),
        ...(beats ?? []).map((beat) => ({
          id: String(beat.id),
          title: String(beat.title || "Untitled"),
          price: beat.price_basic != null ? Number(beat.price_basic) : null,
          active: beat.is_published !== false,
        })),
      ],
      packs: uploadRows
        .filter((row) => row.kind === "pack")
        .map((row) => {
          const meta =
            row.metadata && typeof row.metadata === "object"
              ? (row.metadata as Record<string, unknown>)
              : {};
          return {
            id: String(row.id),
            title: String(row.title || "Untitled"),
            price: Number(meta.price ?? meta.price_basic) || null,
            active: row.status === "published",
          };
        }),
      vault: uploadRows
        .filter((row) => row.kind === "vault")
        .map((row) => {
          const meta =
            row.metadata && typeof row.metadata === "object"
              ? (row.metadata as Record<string, unknown>)
              : {};
          return {
            id: String(row.id),
            title: String(row.title || "Untitled"),
            price: Number(meta.price ?? meta.price_basic) || null,
            active: row.status === "published",
          };
        }),
      photos: uploadRows
        .filter((row) => row.kind === "photo")
        .map((row) => {
          const meta =
            row.metadata && typeof row.metadata === "object"
              ? (row.metadata as Record<string, unknown>)
              : {};
          return {
            id: String(row.id),
            title: String(row.title || "Untitled"),
            price: Number(meta.price ?? meta.price_basic) || null,
            active: row.status === "published",
          };
        }),
    };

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
      saleCatalog,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load owner CMS.";
    console.error("[owner:cms]", message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

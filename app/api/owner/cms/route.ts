import { hasPermission, isOwnerAccount } from "@/lib/auth/permissions";
import { requireAnyPermission } from "@/lib/auth/require-admin";
import { defaultMasterSale, type SiteSettings } from "@/lib/site-cms";
import {
  ensureCmsSeeded,
  loadFaqs,
  loadPackages,
  loadPromos,
  loadSections,
  loadSettings,
} from "@/lib/owner-cms-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPodcastPackageId } from "@/lib/podcast";
import { loadPodcastBookingDetails, summarizePodcastBooking } from "@/lib/podcast-server";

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

    const { data: bookingRows } = await admin
      .from("bookings")
      .select(
        "id,client_name,client_email,project_title,package_id,package_name,status,rush,payment_option,stems_url,quoted_price_cents,due_today_cents,created_at,attestation_hash,reference_url,mix_notes,editing_notes",
      )
      .order("created_at", { ascending: false })
      .limit(40);

    const canSeeBookings = hasPermission(
      { role: auth.profile.role, permissions: auth.profile.permissions },
      "promos_orders",
    );
    const visibleBookings = canSeeBookings ? (bookingRows ?? []) : [];
    const podcastDetails = await loadPodcastBookingDetails(
      admin,
      visibleBookings.filter((row) => isPodcastPackageId(row.package_id)).map((row) => String(row.id)),
    );
    const bookings = await Promise.all(
      visibleBookings.map(async ({ client_email, payment_option, stems_url, ...row }) => ({
        ...row,
        email: client_email,
        payment: payment_option,
        podcast: isPodcastPackageId(row.package_id)
          ? await summarizePodcastBooking(
              { ...row, payment_option, stems_url },
              podcastDetails.get(String(row.id)),
            )
          : null,
      })),
    );

    const { data: orders } = await admin
      .from("orders")
      .select("id,order_number,items,total_amount,status,created_at,user_id")
      .order("created_at", { ascending: false })
      .limit(40);

    const beatsFull = await admin
      .from("beats")
      .select(
        "id,title,genre,bpm,key,price_basic,price_premium,price_exclusive,is_published,sort_order,is_featured,created_at,is_hidden,hidden_at,deleted_at",
      )
      .or("is_hidden.is.null,is_hidden.eq.false")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(60);
    const beats = beatsFull.error
      ? (
          await admin
            .from("beats")
            .select(
              "id,title,genre,bpm,key,price_basic,price_premium,price_exclusive,is_published,sort_order,is_featured,created_at",
            )
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(60)
        ).data
      : beatsFull.data;

    const uploadsFull = await admin
      .from("uploads")
      .select("id,kind,title,status,metadata,created_at,is_hidden,hidden_at,deleted_at")
      .is("deleted_at", null)
      .neq("status", "deleted")
      .or("is_hidden.is.null,is_hidden.eq.false")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(200);
    const uploadRows =
      (uploadsFull.error
        ? (
            await admin
              .from("uploads")
              .select("id,kind,title,status,metadata,created_at")
              .neq("status", "deleted")
              .order("sort_order", { ascending: true })
              .order("created_at", { ascending: false })
              .limit(200)
          ).data
        : uploadsFull.data) ?? [];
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

    const access = { role: auth.profile.role, permissions: auth.profile.permissions };
    const owner = isOwnerAccount(access);
    const pricing = owner || hasPermission(access, "pricing_view") || hasPermission(access, "pricing_edit");
    const promosAccess = owner || hasPermission(access, "promos_orders");
    const beatsAccess = owner || hasPermission(access, "beats_view") || hasPermission(access, "beats_edit");
    const homeAccess = owner || hasPermission(access, "homepage");
    const faqAccess = owner || hasPermission(access, "faq");
    const legalAccess = owner || hasPermission(access, "legal_email");

    const visibleSettings: SiteSettings = { ...settings };
    if (!pricing) {
      visibleSettings.license_basic = 0;
      visibleSettings.license_premium = 0;
      visibleSettings.license_exclusive = 0;
      visibleSettings.mastering_addon = 0;
      visibleSettings.multi_beat_discount_pct = 0;
      visibleSettings.master_sale = defaultMasterSale();
    }
    if (!legalAccess) {
      visibleSettings.notify_email = "";
      visibleSettings.reply_email = "";
    }

    return Response.json({
      ok: true,
      packages: pricing ? packages : [],
      settings: visibleSettings,
      sections: homeAccess ? sections : [],
      faqs: faqAccess ? faqs : [],
      promos: promosAccess ? promos : [],
      bookings: promosAccess ? bookings : [],
      orders: promosAccess ? (orders ?? []) : [],
      beats: beatsAccess || pricing ? (beats ?? []) : [],
      saleCatalog: pricing || beatsAccess ? saleCatalog : { packages: [], beats: [], packs: [], vault: [], photos: [] },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load owner CMS.";
    console.error("[owner:cms]", message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

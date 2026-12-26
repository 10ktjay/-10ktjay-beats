import { connection } from "next/server";
import { isAdminOrOwner } from "@/lib/auth/permissions";
import { requireAdminSession } from "@/lib/auth/require-admin";
import {
  DEFAULT_MERCH_SIZES,
  MERCH_ADMIN_SELECT,
  dollarsToCents,
  mapMerchRow,
  parseFulfillmentType,
  parseMerchSizes,
  safeMerchWebhookUrl,
} from "@/lib/merch";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

async function requireMerchAdmin() {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  if (!isAdminOrOwner({ role: auth.profile.role })) {
    return { ok: false as const, status: 403, error: "Admin or owner access required." };
  }
  return auth;
}

function merchClient() {
  if (!hasServiceRoleKey()) return null;
  return createServiceRoleClient();
}

function revalidateMerch() {
  try {
    revalidatePath("/merch");
    revalidatePath("/api/admin/merch");
  } catch (err) {
    console.info("[revalidate:merch]", err instanceof Error ? err.message : err);
  }
}

function parseCentsField(value: unknown, label: string) {
  if (value == null || value === "") return { ok: true as const, cents: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return { ok: false as const, error: `${label} must be a whole number of cents, 0 or greater.` };
  }
  return { ok: true as const, cents: n };
}

function parsePriceCents(body: { price_cents?: unknown; price?: unknown }) {
  if (body.price_cents !== undefined) return parseCentsField(body.price_cents, "Price");
  if (body.price !== undefined) {
    const cents = dollarsToCents(body.price);
    if (cents == null) return { ok: false as const, error: "Price must be a number 0 or greater." };
    return { ok: true as const, cents };
  }
  return { ok: true as const, cents: null };
}

function parseSaleCents(body: { sale_price_cents?: unknown; sale_price?: unknown }) {
  if (body.sale_price_cents !== undefined) {
    if (body.sale_price_cents == null || body.sale_price_cents === "") {
      return { ok: true as const, cents: null };
    }
    return parseCentsField(body.sale_price_cents, "Sale price");
  }
  if (body.sale_price !== undefined) {
    if (body.sale_price == null || body.sale_price === "") return { ok: true as const, cents: null };
    const cents = dollarsToCents(body.sale_price);
    if (cents == null) return { ok: false as const, error: "Sale price must be a number 0 or greater." };
    return { ok: true as const, cents };
  }
  return { ok: true as const, cents: undefined };
}

function parseSortOrder(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return null;
  return n;
}

function parseFulfillmentFields(body: {
  fulfillment_type?: unknown;
  fulfillment_provider?: unknown;
  external_sku?: unknown;
  fulfillment_webhook_url?: unknown;
}) {
  const patch: Record<string, unknown> = {};
  if (body.fulfillment_type !== undefined) {
    const type = parseFulfillmentType(body.fulfillment_type);
    if (!type) {
      return { ok: false as const, error: "Fulfillment must be Self-Ship, Print-on-Demand, or Third-Party." };
    }
    patch.fulfillment_type = type;
  }
  if (body.fulfillment_provider !== undefined) {
    patch.fulfillment_provider = String(body.fulfillment_provider ?? "").trim() || null;
  }
  if (body.external_sku !== undefined) {
    patch.external_sku = String(body.external_sku ?? "").trim() || null;
  }
  if (body.fulfillment_webhook_url !== undefined) {
    const raw = String(body.fulfillment_webhook_url ?? "").trim();
    if (!raw) {
      patch.fulfillment_webhook_url = null;
    } else {
      const safe = safeMerchWebhookUrl(raw);
      if (!safe) {
        return { ok: false as const, error: "Fulfillment webhook must be a public HTTPS URL." };
      }
      patch.fulfillment_webhook_url = safe;
    }
  }
  return { ok: true as const, patch };
}

export async function GET() {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = merchClient();
  if (!admin) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot read merch_items." },
      { status: 503 },
    );
  }

  const { data, error } = await admin
    .from("merch_items")
    .select(MERCH_ADMIN_SELECT)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    return Response.json(
      { ok: false, error: error.message, items: [] },
      { status: error.message.toLowerCase().includes("merch_items") ? 503 : 500 },
    );
  }

  return Response.json({
    ok: true,
    items: (data ?? []).map((row) => mapMerchRow(row as Record<string, unknown>)),
  });
}

export async function POST(request: Request) {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = merchClient();
  if (!admin) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot write merch_items." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    title?: unknown;
    description?: unknown;
    price_cents?: unknown;
    price?: unknown;
    sale_price_cents?: unknown;
    sale_price?: unknown;
    on_sale?: unknown;
    image_url?: unknown;
    sizes?: unknown;
    active?: unknown;
    sort_order?: unknown;
    fulfillment_type?: unknown;
    fulfillment_provider?: unknown;
    external_sku?: unknown;
    fulfillment_webhook_url?: unknown;
  } | null;

  const title = String(body?.title ?? "").trim();
  if (!title) return Response.json({ ok: false, error: "Title is required." }, { status: 400 });

  const price = parsePriceCents(body ?? {});
  if (!price.ok) return Response.json({ ok: false, error: price.error }, { status: 400 });
  if (price.cents == null) {
    return Response.json({ ok: false, error: "Price is required." }, { status: 400 });
  }

  const sale = parseSaleCents(body ?? {});
  if (!sale.ok) return Response.json({ ok: false, error: sale.error }, { status: 400 });

  if (body?.on_sale !== undefined && typeof body.on_sale !== "boolean") {
    return Response.json({ ok: false, error: "on_sale must be a boolean." }, { status: 400 });
  }
  const onSale = body?.on_sale === true;
  const saleCents = sale.cents === undefined ? null : sale.cents;
  if (onSale && saleCents == null) {
    return Response.json({ ok: false, error: "Sale price is required when an item is on sale." }, { status: 400 });
  }

  const sizes = parseMerchSizes(body?.sizes ?? [...DEFAULT_MERCH_SIZES]);
  if (!sizes) return Response.json({ ok: false, error: "Sizes must be short labels." }, { status: 400 });

  let sortOrder = 0;
  if (body?.sort_order !== undefined) {
    const parsed = parseSortOrder(body.sort_order);
    if (parsed == null) {
      return Response.json({ ok: false, error: "sort_order must be an integer." }, { status: 400 });
    }
    sortOrder = parsed;
  }

  const imageUrl = String(body?.image_url ?? "").trim() || null;
  const description = String(body?.description ?? "").trim() || null;
  const active = body?.active === false ? false : true;
  const fulfillment = parseFulfillmentFields({
    fulfillment_type: body?.fulfillment_type ?? "self_ship",
    fulfillment_provider: body?.fulfillment_provider,
    external_sku: body?.external_sku,
    fulfillment_webhook_url: body?.fulfillment_webhook_url,
  });
  if (!fulfillment.ok) return Response.json({ ok: false, error: fulfillment.error }, { status: 400 });

  const { data, error } = await admin
    .from("merch_items")
    .insert({
      title,
      description,
      price_cents: price.cents,
      sale_price_cents: saleCents,
      on_sale: onSale,
      image_url: imageUrl,
      sizes,
      active,
      sort_order: sortOrder,
      fulfillment_type: fulfillment.patch.fulfillment_type ?? "self_ship",
      fulfillment_provider: fulfillment.patch.fulfillment_provider ?? null,
      external_sku: fulfillment.patch.external_sku ?? null,
      fulfillment_webhook_url: fulfillment.patch.fulfillment_webhook_url ?? null,
      updated_at: new Date().toISOString(),
    })
    .select(MERCH_ADMIN_SELECT)
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateMerch();
  return Response.json({ ok: true, item: mapMerchRow(data as Record<string, unknown>) });
}

export async function PATCH(request: Request) {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = merchClient();
  if (!admin) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot update merch_items." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    title?: unknown;
    description?: unknown;
    price_cents?: unknown;
    price?: unknown;
    sale_price_cents?: unknown;
    sale_price?: unknown;
    on_sale?: unknown;
    image_url?: unknown;
    sizes?: unknown;
    active?: unknown;
    sort_order?: unknown;
    fulfillment_type?: unknown;
    fulfillment_provider?: unknown;
    external_sku?: unknown;
    fulfillment_webhook_url?: unknown;
  } | null;

  const id = String(body?.id ?? "").trim();
  if (!id) return Response.json({ ok: false, error: "Item id is required." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body?.title !== undefined) {
    const title = String(body.title).trim();
    if (!title) return Response.json({ ok: false, error: "Title is required." }, { status: 400 });
    patch.title = title;
  }
  if (body?.description !== undefined) patch.description = String(body.description ?? "").trim() || null;
  if (body?.price_cents !== undefined || body?.price !== undefined) {
    const price = parsePriceCents(body);
    if (!price.ok) return Response.json({ ok: false, error: price.error }, { status: 400 });
    if (price.cents == null) {
      return Response.json({ ok: false, error: "Price must be a number 0 or greater." }, { status: 400 });
    }
    patch.price_cents = price.cents;
  }
  if (body?.sale_price_cents !== undefined || body?.sale_price !== undefined) {
    const sale = parseSaleCents(body);
    if (!sale.ok) return Response.json({ ok: false, error: sale.error }, { status: 400 });
    patch.sale_price_cents = sale.cents === undefined ? null : sale.cents;
  }
  if (body?.on_sale !== undefined) {
    if (typeof body.on_sale !== "boolean") {
      return Response.json({ ok: false, error: "on_sale must be a boolean." }, { status: 400 });
    }
    patch.on_sale = body.on_sale;
  }
  if (body?.image_url !== undefined) patch.image_url = String(body.image_url ?? "").trim() || null;
  if (body?.sizes !== undefined) {
    const sizes = parseMerchSizes(body.sizes);
    if (!sizes) return Response.json({ ok: false, error: "Sizes must be short labels." }, { status: 400 });
    patch.sizes = sizes;
  }
  if (body?.active !== undefined) {
    if (typeof body.active !== "boolean") {
      return Response.json({ ok: false, error: "active must be a boolean." }, { status: 400 });
    }
    patch.active = body.active;
  }
  if (body?.sort_order !== undefined) {
    const parsed = parseSortOrder(body.sort_order);
    if (parsed == null) {
      return Response.json({ ok: false, error: "sort_order must be an integer." }, { status: 400 });
    }
    patch.sort_order = parsed;
  }
  const fulfillment = parseFulfillmentFields(body ?? {});
  if (!fulfillment.ok) return Response.json({ ok: false, error: fulfillment.error }, { status: 400 });
  Object.assign(patch, fulfillment.patch);

  if (patch.on_sale === true) {
    let saleCents = typeof patch.sale_price_cents === "number" ? patch.sale_price_cents : null;
    if (saleCents == null && patch.sale_price_cents === undefined) {
      const { data: existing } = await admin
        .from("merch_items")
        .select("sale_price_cents")
        .eq("id", id)
        .maybeSingle();
      saleCents =
        existing && typeof (existing as { sale_price_cents?: unknown }).sale_price_cents === "number"
          ? ((existing as { sale_price_cents: number }).sale_price_cents)
          : null;
    }
    if (saleCents == null) {
      return Response.json(
        { ok: false, error: "Sale price is required when an item is on sale." },
        { status: 400 },
      );
    }
  }

  const { data, error } = await admin
    .from("merch_items")
    .update(patch)
    .eq("id", id)
    .select(MERCH_ADMIN_SELECT)
    .maybeSingle();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return Response.json({ ok: false, error: "Merch item not found." }, { status: 404 });
  revalidateMerch();
  return Response.json({ ok: true, item: mapMerchRow(data as Record<string, unknown>) });
}

export async function DELETE(request: Request) {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = merchClient();
  if (!admin) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot delete merch_items." },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = String(body?.id ?? url.searchParams.get("id") ?? "").trim();
  if (!id) return Response.json({ ok: false, error: "Item id is required." }, { status: 400 });

  const { error } = await admin.from("merch_items").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateMerch();
  return Response.json({ ok: true });
}

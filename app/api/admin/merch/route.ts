import { connection } from "next/server";
import { isAdminOrOwner } from "@/lib/auth/permissions";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { mapMerchRow } from "@/lib/merch";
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

function parsePrice(value: unknown) {
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) return null;
  return Math.round(price * 100) / 100;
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
    .select("id,title,price,image_url,description,active,created_at,updated_at")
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
    price?: unknown;
    image_url?: unknown;
    description?: unknown;
    active?: unknown;
  } | null;

  const title = String(body?.title ?? "").trim();
  const price = parsePrice(body?.price);
  if (!title) return Response.json({ ok: false, error: "Title is required." }, { status: 400 });
  if (price == null) return Response.json({ ok: false, error: "Price must be a number 0 or greater." }, { status: 400 });

  const imageUrl = String(body?.image_url ?? "").trim() || null;
  const description = String(body?.description ?? "").trim() || null;
  const active = body?.active === false ? false : true;

  const { data, error } = await admin
    .from("merch_items")
    .insert({
      title,
      price,
      image_url: imageUrl,
      description,
      active,
      updated_at: new Date().toISOString(),
    })
    .select("id,title,price,image_url,description,active,created_at,updated_at")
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
    price?: unknown;
    image_url?: unknown;
    description?: unknown;
    active?: unknown;
  } | null;

  const id = String(body?.id ?? "").trim();
  if (!id) return Response.json({ ok: false, error: "Item id is required." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body?.title !== undefined) {
    const title = String(body.title).trim();
    if (!title) return Response.json({ ok: false, error: "Title is required." }, { status: 400 });
    patch.title = title;
  }
  if (body?.price !== undefined) {
    const price = parsePrice(body.price);
    if (price == null) return Response.json({ ok: false, error: "Price must be a number 0 or greater." }, { status: 400 });
    patch.price = price;
  }
  if (body?.image_url !== undefined) patch.image_url = String(body.image_url ?? "").trim() || null;
  if (body?.description !== undefined) patch.description = String(body.description ?? "").trim() || null;
  if (body?.active !== undefined) {
    if (typeof body.active !== "boolean") {
      return Response.json({ ok: false, error: "active must be a boolean." }, { status: 400 });
    }
    patch.active = body.active;
  }

  const { data, error } = await admin
    .from("merch_items")
    .update(patch)
    .eq("id", id)
    .select("id,title,price,image_url,description,active,created_at,updated_at")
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

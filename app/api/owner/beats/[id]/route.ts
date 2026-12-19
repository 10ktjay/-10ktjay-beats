import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.is_published === "boolean") patch.is_published = body.is_published;
  if (typeof body.title === "string") patch.title = body.title.trim();
  if (typeof body.genre === "string") patch.genre = body.genre;
  if (body.bpm != null) patch.bpm = Number(body.bpm);
  if (typeof body.key === "string") patch.key = body.key;
  if (body.price_basic != null) patch.price_basic = Number(body.price_basic);
  if (body.price_premium != null) patch.price_premium = Number(body.price_premium);
  if (body.price_exclusive != null) patch.price_exclusive = Number(body.price_exclusive);
  if (body.sort_order != null) patch.sort_order = Number(body.sort_order);
  if (typeof body.is_featured === "boolean") patch.is_featured = body.is_featured;

  if (!Object.keys(patch).length) {
    return Response.json({ ok: false, error: "No fields to update." }, { status: 400 });
  }

  const { data, error } = await admin.from("beats").update(patch).eq("id", id).select("*").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, beat: data });
}

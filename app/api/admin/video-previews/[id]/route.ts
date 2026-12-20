import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

function serviceAdmin() {
  if (!hasServiceRoleKey()) {
    return {
      error: Response.json(
        { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot mutate video_previews." },
        { status: 503 },
      ),
      admin: null as ReturnType<typeof createServiceRoleClient>,
    };
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return {
      error: Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 }),
      admin: null as ReturnType<typeof createServiceRoleClient>,
    };
  }
  return { error: null, admin };
}

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const body = (await request.json().catch(() => null)) as { is_featured?: boolean } | null;
  if (typeof body?.is_featured !== "boolean") {
    return Response.json({ ok: false, error: "is_featured boolean required." }, { status: 400 });
  }

  const gate = serviceAdmin();
  if (gate.error) return gate.error;

  const { data, error } = await gate.admin!
    .from("video_previews")
    .update({ is_featured: body.is_featured })
    .eq("id", id)
    .select("id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, preview: data });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = serviceAdmin();
  if (gate.error) return gate.error;

  const { error } = await gate.admin!.from("video_previews").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}

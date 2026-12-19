import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { DEFAULT_SITE_SECTIONS } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

export async function PATCH(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    sections?: Array<{ id: string; label?: string; is_visible?: boolean; sort_order?: number }>;
    reset?: boolean;
  } | null;

  if (body?.reset) {
    await admin.from("site_sections").upsert(
      DEFAULT_SITE_SECTIONS.map((section) => ({
        id: section.id,
        label: section.label,
        is_visible: section.is_visible,
        sort_order: section.sort_order,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "id" },
    );
    return Response.json({ ok: true, sections: DEFAULT_SITE_SECTIONS });
  }

  const sections = Array.isArray(body?.sections) ? body.sections : [];
  if (!sections.length) return Response.json({ ok: false, error: "sections required." }, { status: 400 });

  for (const section of sections) {
    await admin
      .from("site_sections")
      .upsert({
        id: section.id,
        label: section.label ?? section.id,
        is_visible: section.is_visible !== false,
        sort_order: Number(section.sort_order ?? 0),
        updated_at: new Date().toISOString(),
      });
  }

  const { data } = await admin.from("site_sections").select("*").order("sort_order", { ascending: true });
  return Response.json({
    ok: true,
    sections:
      data?.map((row) => ({
        id: String(row.id),
        label: String(row.label),
        is_visible: row.is_visible !== false,
        sort_order: Number(row.sort_order ?? 0),
      })) ?? sections,
  });
}

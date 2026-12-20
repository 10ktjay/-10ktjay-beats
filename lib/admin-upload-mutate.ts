import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { deleteFromR2, extractR2Key } from "@/lib/r2";

export function requireServiceAdmin() {
  if (!hasServiceRoleKey()) {
    return {
      error: Response.json(
        {
          ok: false,
          error: "SUPABASE_SERVICE_ROLE_KEY missing — admin mutations need the service role.",
        },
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

/** Best-effort delete of every R2 key/url found in a row. */
export async function purgeR2Keys(...values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  for (const value of values) {
    const key = extractR2Key(value) || (value && !value.includes("://") ? value.trim() : null);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    await deleteFromR2(key);
  }
  return [...seen];
}

export async function swapSortOrder(
  admin: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  table: "uploads" | "video_previews" | "ab_demos",
  id: string,
  direction: "up" | "down",
  extraFilter?: { column: string; value: string | boolean },
) {
  let query = admin.from(table).select("id,sort_order,created_at").order("sort_order", { ascending: true }).order("created_at", {
    ascending: false,
  });
  if (extraFilter) {
    query = query.eq(extraFilter.column, extraFilter.value);
  }
  const { data, error } = await query.limit(200);
  if (error) return { ok: false as const, error: error.message };
  const rows = data ?? [];
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return { ok: false as const, error: "Row not found." };
  const neighbor = direction === "up" ? index - 1 : index + 1;
  if (neighbor < 0 || neighbor >= rows.length) {
    return { ok: true as const, moved: false as const };
  }

  const a = rows[index];
  const b = rows[neighbor];
  const aOrder = typeof a.sort_order === "number" ? a.sort_order : index;
  const bOrder = typeof b.sort_order === "number" ? b.sort_order : neighbor;

  // If orders collide, rewrite sequential orders then swap neighbors.
  if (aOrder === bOrder) {
    for (let i = 0; i < rows.length; i++) {
      await admin.from(table).update({ sort_order: i }).eq("id", rows[i].id);
    }
    const newA = direction === "up" ? index - 1 : index + 1;
    const newB = index;
    await admin.from(table).update({ sort_order: newA }).eq("id", a.id);
    await admin.from(table).update({ sort_order: newB }).eq("id", b.id);
    return { ok: true as const, moved: true as const };
  }

  const { error: e1 } = await admin.from(table).update({ sort_order: bOrder }).eq("id", a.id);
  const { error: e2 } = await admin.from(table).update({ sort_order: aOrder }).eq("id", b.id);
  if (e1 || e2) return { ok: false as const, error: (e1 || e2)?.message || "Reorder failed." };
  return { ok: true as const, moved: true as const };
}

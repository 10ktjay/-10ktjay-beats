import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const [orders, reactions, qa, stories] = await Promise.all([
    admin
      .from("orders")
      .select("id,order_number,total_amount,status,created_at,items")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("reactions")
      .select("id,track_title,status,created_at,artist_name")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("qa_questions")
      .select("id,topic,question,status,created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("anonymous_stories")
      .select("id,story_text,location_text,status,created_at,author_name")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  return Response.json({
    ok: true,
    activity: {
      orders: orders.data ?? [],
      reactions: reactions.data ?? [],
      qa: qa.data ?? [],
      stories: stories.data ?? [],
      errors: {
        orders: orders.error?.message ?? null,
        reactions: reactions.error?.message ?? null,
        qa: qa.error?.message ?? null,
        stories: stories.error?.message ?? null,
      },
    },
  });
}

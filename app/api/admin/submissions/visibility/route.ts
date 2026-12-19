import { requireSubmissionOwnerClient } from "@/lib/auth/require-submission-owner";
import { hubTableForKind, parseHubKind } from "@/lib/hub";

/**
 * Toggle or set is_hidden on a hub submission (Master Owner + service role).
 */
export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: string;
    isHidden?: boolean;
  } | null;

  const id = body?.id?.trim();
  const kind = parseHubKind(body?.kind);
  if (!id || !kind) {
    return Response.json({ ok: false, error: "id and kind are required." }, { status: 400 });
  }

  const gate = await requireSubmissionOwnerClient();
  if (!gate.ok) {
    return Response.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  const table = hubTableForKind(kind);
  let nextHidden = body?.isHidden;

  if (typeof nextHidden !== "boolean") {
    const { data: current, error: readError } = await gate.admin
      .from(table)
      .select("id,is_hidden")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      console.error("[submissions:visibility:read]", readError.message);
      return Response.json(
        {
          ok: false,
          error:
            readError.message.includes("is_hidden")
              ? "Missing is_hidden column. Run the submissions_hide_flag SQL migration in Supabase."
              : "Could not read submission visibility.",
        },
        { status: 500 },
      );
    }
    if (!current) {
      return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
    }
    nextHidden = !Boolean(current.is_hidden);
  }

  // Only flip visibility — never touch status / completed_at (works for queued + completed alike).
  const { data, error } = await gate.admin
    .from(table)
    .update({ is_hidden: nextHidden })
    .eq("id", id)
    .select("id,is_hidden,status,completed_at")
    .maybeSingle();

  if (error) {
    console.error("[submissions:visibility]", error.message);
    return Response.json(
      {
        ok: false,
        error:
          error.message.includes("is_hidden")
            ? "Missing is_hidden column. Run the submissions_hide_flag SQL migration in Supabase."
            : "Could not update visibility. Try again.",
      },
      { status: 500 },
    );
  }

  if (!data) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  return Response.json({
    ok: true,
    id: data.id,
    kind,
    isHidden: Boolean(data.is_hidden),
    status: data.status ?? null,
    completedAt: data.completed_at ?? null,
    actor: gate.profile.email,
  });
}

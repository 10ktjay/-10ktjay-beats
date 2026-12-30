import { sendRevisionRequestAlert } from "@/lib/studio/emails";
import { mapNote, updateOrder, UUID_RE } from "@/lib/studio/orders";
import { clientView, isActive, noteSeconds, readBody, text, withOrder, type IdCtx } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";

/** Body: { action: "add", text, timestampSeconds } | { action: "delete", noteId } | { action: "submit" } */
export async function POST(request: Request, ctx: IdCtx) {
  return withOrder(
    request,
    ctx.params,
    async ({ admin, order, token }) => {
      if (!isActive(order)) return fail("Revision notes open once the booking is paid.", 409);
      const body = await readBody(request);
      const id = order.order_id;
      let current = order;

      if (body.action === "add") {
        const note = text(body.text, 2000);
        const seconds = noteSeconds(body.timestampSeconds);
        if (!note) return fail("Write a note first.");
        if (seconds == null) return fail("Enter a valid timestamp.");
        const { data: drafts } = await admin.from("revision_notes").select("id").eq("order_id", id).eq("author_role", "client").is("submitted_at", null);
        if ((drafts?.length ?? 0) >= 50) return fail("Submit your current notes before adding more.", 409);
        const { error } = await admin.from("revision_notes").insert({
          order_id: id,
          author_role: "client",
          author_name: order.client_name || order.client_email,
          timestamp_seconds: seconds,
          note_text: note,
        });
        if (error) throw new Error(error.message);
      } else if (body.action === "delete") {
        const noteId = text(body.noteId, 40);
        if (!UUID_RE.test(noteId)) return fail("Note not found.", 404);
        const { data, error } = await admin
          .from("revision_notes")
          .delete()
          .eq("id", noteId)
          .eq("order_id", id)
          .eq("author_role", "client")
          .is("submitted_at", null)
          .select("id");
        if (error) throw new Error(error.message);
        if (!data?.length) return fail("Only unsent notes can be removed.", 404);
      } else if (body.action === "submit") {
        const { data: drafts } = await admin.from("revision_notes").select("id").eq("order_id", id).eq("author_role", "client").is("submitted_at", null);
        if (!drafts?.length) return fail("Add at least one new note before submitting.");
        const round = order.revision_rounds + 1;
        const claimed = await updateOrder(admin, id, { revision_rounds: round }, { revision_rounds: order.revision_rounds });
        if (!claimed) return fail("This request is already being submitted.", 409);
        const { data, error } = await admin
          .from("revision_notes")
          .update({ submitted_at: new Date().toISOString(), round })
          .eq("order_id", id)
          .eq("author_role", "client")
          .is("submitted_at", null)
          .select("*");
        if (error || !data?.length) {
          await updateOrder(admin, id, { revision_rounds: order.revision_rounds }, { revision_rounds: round });
          if (error) throw new Error(error.message);
          return fail("Add at least one new note before submitting.");
        }
        current = claimed;
        const notes = data.map(mapNote).sort((a, b) => a.timestampSeconds - b.timestampSeconds);
        await sendRevisionRequestAlert(admin, claimed, notes, round);
      } else {
        return fail("Unknown action.");
      }
      return ok({ order: await clientView(admin, current, token) });
    },
    "studio-notes",
  );
}

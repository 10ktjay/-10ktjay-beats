import { writeAuditLog } from "@/lib/audit-log";
import { getStripe } from "@/lib/stripe";
import { DEFAULT_CALENDAR, isValidDate, minutesOf, zonedToUtc } from "@/lib/studio/calendar";
import { isMeetingPlatform, safeHttp } from "@/lib/studio/config";
import {
  sendBalanceEmail,
  sendCancellationEmail,
  sendFinalReadyEmail,
  sendPreviewReadyEmail,
  sendRevisionReplyEmail,
  sendUpdatedInvite,
} from "@/lib/studio/emails";
import { getOrder, loadPrefs, mapNote, updateOrder, UUID_RE } from "@/lib/studio/orders";
import { adminView, isActive, noteSeconds, readBody, text, withAdmin, type IdCtx } from "@/lib/studio/route";
import { loadCalendarSettings, releaseSlot, reserveSlot } from "@/lib/studio/server-calendar";
import { fail, ok } from "@/lib/studio/server-config";
import { createDeliveryUpload, deliveryContentType, deliveryObjectExists, isDeliveryKeyFor, type DeliveryKind } from "@/lib/studio/storage";
import type { StudioOrderRow } from "@/lib/studio/types";

export async function GET(_request: Request, ctx: IdCtx) {
  return withAdmin("promos_orders", async ({ admin }) => {
    const order = await getOrder(admin, (await ctx.params).id);
    return ok({ order: order ? await adminView(admin, order) : null });
  });
}

export async function POST(request: Request, ctx: IdCtx) {
  return withAdmin("promos_orders", async ({ admin, profile }) => {
    const { id } = await ctx.params;
    const order = await getOrder(admin, id);
    if (!order) return fail("Booking not found.", 404);
    const body = await readBody(request);
    const action = text(body.action, 40);
    const kind: DeliveryKind = body.kind === "final" ? "final" : "preview";
    const now = new Date().toISOString();
    let current = order;
    let message = "Saved.";
    const save = async (patch: Partial<StudioOrderRow>) => {
      current = (await updateOrder(admin, id, patch)) ?? current;
      return current;
    };
    const mailed = (sent: boolean, done: string) => (sent ? done : "Saved, but the email could not be sent.");

    if (action === "upload") {
      const result = await createDeliveryUpload(id, kind, text(body.filename, 200), Number(body.size));
      return result.ok ? ok(result) : fail(result.error);
    }

    switch (action) {
      case "attach": {
        const key = text(body.key, 400);
        const name = text(body.filename, 200);
        const type = deliveryContentType(kind, key);
        if (!isDeliveryKeyFor(key, id, kind) || !type) return fail("Invalid upload.");
        if (!(await deliveryObjectExists(key))) return fail("The uploaded file was not found. Upload it again.");
        await save(
          kind === "final"
            ? { final_file_key: key, final_file_name: name || "final-files", final_email_sent_at: null }
            : { preview_file_key: key, preview_file_name: name || "preview", preview_content_type: type },
        );
        message = kind === "final" ? "Final file attached." : "Preview attached.";
        break;
      }
      case "detach":
        await save(
          kind === "final"
            ? { final_file_key: null, final_file_name: null, final_email_sent_at: null }
            : { preview_file_key: null, preview_file_name: null, preview_content_type: null },
        );
        message = "File removed from this booking.";
        break;
      case "schedule": {
        if (!isActive(order)) return fail("Only paid bookings can be scheduled.", 409);
        const date = text(body.date, 10);
        const time = text(body.time, 5);
        const rawUrl = text(body.meetingUrl, 1000);
        const url = safeHttp(rawUrl);
        if (rawUrl && !url) return fail("Meeting link must start with https://.");
        const needed = body.meetingNeeded === true;
        const patch: Partial<StudioOrderRow> = {
          meeting_needed: needed,
          meeting_platform: needed && isMeetingPlatform(body.meetingPlatform) ? body.meetingPlatform : null,
          meeting_url: needed ? url || null : null,
          calendar_sequence: order.calendar_sequence + 1,
        };
        if (date || time) {
          const minutes = minutesOf(time);
          if (!isValidDate(date) || Number.isNaN(minutes)) return fail("Pick a valid date and time.");
          const settings = (await loadCalendarSettings(admin)) ?? DEFAULT_CALENDAR;
          const start = zonedToUtc(date, minutes);
          const length = order.session_start && order.session_end ? Date.parse(order.session_end) - Date.parse(order.session_start) : settings.slotMinutes * 60_000;
          const startIso = new Date(start).toISOString();
          const endIso = new Date(start + length).toISOString();
          if (!order.session_start || Date.parse(order.session_start) !== start) {
            const reserved = await reserveSlot(admin, { orderId: id, start: startIso, end: endIso, bufferMinutes: settings.bufferMinutes, status: "confirmed" });
            if (reserved === "conflict") return fail("That time overlaps another booking (including buffer).", 409);
            if (reserved === "error") return fail("Could not reserve that time.", 500);
            Object.assign(patch, { session_start: startIso, session_end: endIso, schedule_conflict: false });
          }
        }
        await save(patch);
        message = "Session updated.";
        if (body.notify === true) message = mailed(await sendUpdatedInvite(admin, current), "Session updated and invite sent.");
        break;
      }
      case "invite":
        if (!isActive(order)) return fail("Only paid bookings have invites.", 409);
        await save({ calendar_sequence: order.calendar_sequence + 1 });
        if (!(await sendUpdatedInvite(admin, current))) return fail("The invite email could not be sent.", 502);
        message = "Updated invite sent.";
        break;
      case "cancel": {
        const reason = text(body.reason, 500);
        if (!reason) return fail("Add a cancellation reason.");
        if (order.payment_status === "cancelled") return fail("Already cancelled.", 409);
        const updated = await updateOrder(
          admin,
          id,
          { payment_status: "cancelled", cancelled_at: now, cancel_reason: reason, calendar_sequence: order.calendar_sequence + 1 },
          { payment_status: order.payment_status },
        );
        if (!updated) return fail("This booking just changed. Refresh and try again.", 409);
        current = updated;
        await releaseSlot(admin, id);
        await admin.from("bookings").update({ status: "Cancelled" }).eq("id", id);
        const open = order.payment_status === "pending" ? order.checkout_session_id : order.payment_status === "deposit_paid" ? order.balance_session_id : null;
        if (open) await getStripe()?.checkout.sessions.expire(open).catch(() => undefined);
        message = isActive(order) ? mailed(await sendCancellationEmail(admin, current), "Booking cancelled and client notified.") : "Booking cancelled.";
        break;
      }
      case "balance":
      case "reminder": {
        if (order.payment_status !== "deposit_paid") return fail("No balance is due on this booking.", 409);
        const reminder = action === "reminder";
        if (reminder && order.user_id && !(await loadPrefs(admin, order.user_id)).emailReminders) {
          return fail("This client turned off reminder emails. Use Send Final Balance Link instead.", 409);
        }
        if (!(await sendBalanceEmail(admin, order, reminder))) return fail("The email could not be sent.", 502);
        await save(reminder ? { balance_reminder_sent_at: now, balance_link_sent_at: order.balance_link_sent_at ?? now } : { balance_link_sent_at: now });
        message = reminder ? "Balance reminder sent." : "Final balance link sent.";
        break;
      }
      case "notify-final":
        if (order.payment_status !== "paid_in_full" || !order.final_file_key) return fail("Final files can be sent only after full payment and upload.", 409);
        if (!(await sendFinalReadyEmail(admin, order))) return fail("The email could not be sent.", 502);
        current = (await getOrder(admin, id)) ?? order;
        message = "Final files email sent.";
        break;
      case "notify-preview":
        if (!isActive(order) || !order.preview_file_key) return fail("Upload a preview on a paid booking first.", 409);
        if (!(await sendPreviewReadyEmail(admin, order))) return fail("The email could not be sent.", 502);
        message = "Preview email sent.";
        break;
      case "note": {
        const note = text(body.text, 2000);
        const seconds = noteSeconds(body.timestampSeconds);
        if (!note || seconds == null) return fail("Add a note and a valid timestamp.");
        const { data, error } = await admin
          .from("revision_notes")
          .insert({ order_id: id, author_role: "admin", author_name: "10K Studio", timestamp_seconds: seconds, note_text: note, submitted_at: now })
          .select("*")
          .single();
        if (error) throw new Error(error.message);
        const sent = isActive(order) && (await sendRevisionReplyEmail(admin, order, mapNote(data)));
        message = sent ? "Reply posted and emailed." : "Reply posted.";
        break;
      }
      case "resolve": {
        const noteId = text(body.noteId, 40);
        if (!UUID_RE.test(noteId)) return fail("Note not found.", 404);
        const { error } = await admin.from("revision_notes").update({ resolved: body.resolved !== false }).eq("id", noteId).eq("order_id", id);
        if (error) throw new Error(error.message);
        break;
      }
      default:
        return fail("Unknown action.");
    }
    await writeAuditLog({ actor: profile, action: `studio.order.${action}`, targetType: "studio_orders", targetId: id, after: { status: current.payment_status, kind: action === "attach" || action === "detach" ? kind : undefined }, request });
    return ok({ order: await adminView(admin, current), message });
  });
}

import {
  bookingNotifyFromPackage,
  buildBookingFilesReceivedEmail,
  sendBookingOwnerEmail,
} from "@/lib/booking-emails";
import { BOOKING_FILE_MAX_BYTES, isAllowedBookingFilename } from "@/lib/booking-files";
import { resolveBookingDownloadUrl } from "@/lib/booking-download";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { packageById } from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import { podcastPackageForBooking, updatePodcastBookingDetail } from "@/lib/podcast-server";
import { headR2Object, isR2Configured, publicUrlForKey } from "@/lib/r2";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/resend";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { authorizeOrder, getOrder, requestToken } from "@/lib/studio/orders";
import { createClientOrNull } from "@/utils/supabase/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "booking-files", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const body = (await request.json().catch(() => null)) as {
    bookingId?: string;
    returnEmail?: string;
    projectTitle?: string;
    notes?: string;
    referenceUrl?: string;
    externalLink?: string;
    stemKey?: string;
    stemName?: string;
    stemSize?: number;
  } | null;
  if (!body) return error("Invalid JSON body.");

  const bookingId = String(body.bookingId ?? "").trim();
  const returnEmail = String(body.returnEmail ?? "").trim().toLowerCase();
  const projectTitle = String(body.projectTitle ?? "").trim();
  const notes = String(body.notes ?? "").trim();
  const referenceUrl = String(body.referenceUrl ?? "").trim();
  const externalLink = String(body.externalLink ?? "").trim();
  const stemKey = String(body.stemKey ?? "").trim();
  const stemName = String(body.stemName ?? "").trim();
  const stemSize = typeof body.stemSize === "number" ? body.stemSize : 0;

  if (!bookingId) return error("Booking id is required.");
  if (!isEmail(returnEmail)) return error("Add a valid client return email.");
  if (projectTitle && projectTitle.length < 2) return error("Add a project / track name.");
  if (referenceUrl && !isHttpUrl(referenceUrl)) {
    return error("Reference song/video links need to start with http:// or https://.");
  }
  if (externalLink && !isHttpUrl(externalLink)) {
    return error("The file link needs to start with http:// or https://.");
  }
  if (!stemKey && !externalLink) {
    return error("Upload a ZIP, stems, WAV, or video file, or paste a Google Drive, Dropbox, or WeTransfer link.");
  }
  if (stemKey && !stemKey.startsWith("bookings/")) return error("stemKey must be under bookings/.");
  if (stemKey && stemName && !isAllowedBookingFilename(stemName)) {
    return error("Book Me files must be ZIP/RAR/7Z, stems or WAV, or video (.mp4 .mov .webm).");
  }
  if (stemKey && stemSize > BOOKING_FILE_MAX_BYTES) {
    return error("That file is over 2 GB. Paste a Drive, Dropbox, or WeTransfer link instead.", 413);
  }

  if (stemKey && isR2Configured()) {
    const head = await headR2Object(stemKey);
    if (!head) return error("The uploaded file was not found in storage. Upload it again.", 400);
    if (head.contentLength != null && head.contentLength > BOOKING_FILE_MAX_BYTES) {
      return error("That file is over 2 GB. Paste a Drive, Dropbox, or WeTransfer link instead.", 413);
    }
  }

  const writer = createServiceRoleClient() ?? (await createClientOrNull());
  if (!writer) return error("Booking storage is not configured.", 503);

  const { data: booking, error: loadError } = await writer
    .from("bookings")
    .select(
      "id,client_name,client_email,project_title,package_id,package_name,payment_option,quoted_price_cents,due_today_cents,mix_notes,editing_notes,stems_url,reference_url,rush,status",
    )
    .eq("id", bookingId)
    .maybeSingle();
  if (loadError || !booking) return error("That booking was not found.", 404);

  const bookingEmail = String(booking.client_email ?? "").trim().toLowerCase();
  if (bookingEmail && bookingEmail !== returnEmail) {
    return error("Return email must match the booking email.", 403);
  }

  let studioOrder;
  try {
    studioOrder = await getOrder(writer, bookingId);
  } catch {
    return error("Booking storage is unavailable. Try again in a moment.", 503);
  }
  if (studioOrder) {
    const access = await authorizeOrder(writer, bookingId, requestToken(request)).catch(() => null);
    if (!access) return error("Open this booking from your confirmation email or profile to send files.", 403);
    if (studioOrder.payment_status === "cancelled") return error("This booking was cancelled.", 409);
  }

  const podcast = await podcastPackageForBooking(writer, booking);
  const pack = podcast?.pack ?? packageById(String(booking.package_id ?? "")) ?? {
    id: String(booking.package_id ?? ""),
    category: "mix" as const,
    name: String(booking.package_name ?? "Book Me package"),
    price: 0,
    days: 0,
    rush: 0,
    summary: "",
    includes: [],
  };

  const storedUrl = stemKey
    ? podcast
      ? `r2://${stemKey}`
      : publicUrlForKey(stemKey) || `r2://${stemKey}`
    : externalLink;
  const nextTitle = projectTitle || String(booking.project_title ?? "");
  const nextNotes = notes || String(booking.mix_notes || booking.editing_notes || "");
  const nextReference = referenceUrl || String(booking.reference_url ?? "");

  const { error: updateError } = await writer
    .from("bookings")
    .update({
      client_email: returnEmail,
      project_title: nextTitle,
      stems_url: storedUrl,
      reference_url: nextReference || null,
      mix_notes: pack.category === "mix" ? nextNotes || null : booking.mix_notes,
      editing_notes: pack.category === "mix" ? booking.editing_notes : nextNotes || null,
      status: booking.status === "Pending payment" ? booking.status : "Files received",
    })
    .eq("id", bookingId);
  if (updateError) return error("Could not save the file submission.", 503);
  if (podcast) {
    await updatePodcastBookingDetail(writer, bookingId, { extra_link: stemKey && externalLink ? externalLink : null });
  }

  const download = await resolveBookingDownloadUrl({
    stemKey,
    stemsUrl: storedUrl,
    externalLink,
  });

  const ownerMail = await sendBookingOwnerEmail(
    bookingNotifyFromPackage(pack, {
      kind: "files",
      projectName: nextTitle,
      returnEmail,
      clientName: String(booking.client_name ?? ""),
      amountCents: typeof booking.due_today_cents === "number" ? booking.due_today_cents : null,
      quotedPriceCents: typeof booking.quoted_price_cents === "number" ? booking.quoted_price_cents : null,
      payment: String(booking.payment_option ?? ""),
      downloadUrl: download.url,
      downloadLabel: download.label,
      externalLink,
      turnaround: podcast?.turnaround ?? studioOrder?.turnaround_label ?? undefined,
      notes: nextNotes,
      referenceUrl: nextReference,
      bookingId,
      rush: Boolean(booking.rush),
    }),
  );

  const clientBuilt = buildBookingFilesReceivedEmail({
    clientName: String(booking.client_name ?? ""),
    projectName: nextTitle,
    packageName: pack.name,
  });
  const clientMail = await sendEmail({
    to: returnEmail,
    subject: clientBuilt.subject,
    text: clientBuilt.text,
    html: clientBuilt.html,
  });

  const mailed = ownerMail.ok && !ownerMail.stubbed && clientMail.ok && !clientMail.stubbed;
  const stubbed = (ownerMail.ok && ownerMail.stubbed) || (clientMail.ok && clientMail.stubbed);

  return Response.json({
    ok: true,
    bookingId,
    emailed: mailed,
    stubbed,
    downloadUrl: download.url || null,
    message: stubbed
      ? "Files saved. Email is stubbed because Resend is not configured."
      : mailed
        ? `Files received. Confirmation sent to ${returnEmail}.`
        : "Files saved, but a confirmation email failed.",
  });
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

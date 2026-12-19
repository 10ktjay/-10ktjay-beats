import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { GENRES, SHOUTOUT_PLATFORMS } from "@/lib/catalog";
import { geocodeLocation } from "@/lib/geocode";
import { isEmail } from "@/lib/format";
import { collectMediaFromForm, friendlyDbError, parseCoords } from "@/lib/media-upload";
import { validateExternalLink } from "@/lib/link-preview";
import { uploadToR2 } from "@/lib/r2";
import { classifySafeUpload } from "@/lib/safe-upload";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox } from "@/lib/resend";
import { queueReceiptMessage, reactionQueuePosition } from "@/lib/hub-queue";
import { insertActivity, insertReaction } from "@/lib/supabase/studio";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_FILE = 80 * 1024 * 1024;

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const form = await request.formData();
  const artistName = text(form, "artistName");
  const trackTitle = text(form, "trackTitle");
  const genre = text(form, "genre");
  const location = text(form, "location") || text(form, "locationText");
  const bio = text(form, "bio");
  const platform = text(form, "platform");
  const handle = text(form, "handle");
  const trackUrl = text(form, "trackUrl") || text(form, "externalLink");
  const consent = text(form, "consent");
  const email = text(form, "email").toLowerCase();
  const rightsCleared = text(form, "rightsCleared") === "true";
  const upload = form.get("track");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  const formCoords = parseCoords(form);
  const inbox = getBookingInbox();

  if (!artistName) return error("Add the artist name.");
  if (!trackTitle) return error("Add the track title.");
  if (genre && !GENRES.includes(genre)) return error("Pick a genre from the list.");
  if (platform && !SHOUTOUT_PLATFORMS.includes(platform as (typeof SHOUTOUT_PLATFORMS)[number])) {
    return error("Pick a shoutout platform from the list.");
  }
  if (trackUrl) {
    const preview = validateExternalLink(trackUrl);
    if (!preview.ok) return error(preview.error);
  }
  if (file && file.size > MAX_FILE) return error("File is over 80 MB. Paste a link instead.", 413);
  if (file) {
    const safe = classifySafeUpload(file);
    if (!safe.ok) return error(safe.error);
  }
  if (consent !== "public" && consent !== "private") return error("Choose a consent option.");
  if (consent === "private" && !isEmail(email)) return error("Private feedback needs an email.");
  if (!rightsCleared) {
    return error("Confirm you own or have cleared rights to the media you are submitting.");
  }

  const consentLabel = consent === "public" ? "Public / Map" : "Private Email Feedback";

  const collected = await collectMediaFromForm(form, "reactions");
  if (collected.error) return error(collected.error);

  let r2Key: string | null = null;
  let r2Url: string | null = null;
  let r2Stubbed = false;
  if (file) {
    const uploaded = await uploadToR2(file, "reactions");
    if (!uploaded.ok) return error("Could not store that track upload. Try again or paste a link.", 502);
    r2Key = uploaded.key;
    r2Url = uploaded.url;
    r2Stubbed = uploaded.stubbed;
    const safe = classifySafeUpload(file);
    collected.media.unshift({
      type: safe.ok ? safe.kind : "audio",
      url: uploaded.url || `r2://${uploaded.key}`,
      r2_key: uploaded.key,
      mime: safe.ok ? safe.contentType : file.type,
      name: file.name,
    });
  }

  if (trackUrl && !collected.media.some((m) => m.type === "link" && m.url === trackUrl)) {
    collected.media.unshift({ type: "link", url: trackUrl, name: "Track link" });
  }

  if (collected.media.length === 0) {
    return error("Add audio, video, photos, or an external link.");
  }

  const storedTrackUrl =
    trackUrl ||
    collected.media.find((m) => m.type === "audio" || m.type === "link")?.url ||
    r2Url ||
    (r2Key ? `r2://${r2Key}` : "");
  const assetLabel = file?.name || trackUrl || storedTrackUrl || trackTitle;
  const coords =
    formCoords.lat != null && formCoords.lng != null
      ? { lat: formCoords.lat, lng: formCoords.lng }
      : location
        ? await geocodeLocation(location)
        : null;

  const supabaseUser = await createClientOrNull();
  let userId: string | null = null;
  if (supabaseUser) {
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    userId = user?.id ?? null;
  }

  const attestation = buildAttestation({
    emailOrUserId: userId ?? (email || artistName),
    filenameOrUrl: assetLabel,
    consentGranted: rightsCleared,
  });

  const admin = createAdminClient();
  if (!admin) return error("Studio desk is temporarily unavailable. Try again soon.", 503);

  let persisted = false;
  let submissionId = "";
  let queuePosition = 1;
  try {
    const row = await insertReaction(admin, {
      userId,
      artistName,
      trackTitle,
      genre: genre || "Other",
      location: location || "Unknown",
      bio,
      handle: platform ? `${platform}:${handle}` : handle || "—",
      focus: "",
      trackUrl: storedTrackUrl,
      consentPublic: consent === "public",
      email,
      attestation,
      mediaAttachments: collected.media,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });
    submissionId = String(row.id);
    persisted = true;
    queuePosition = await reactionQueuePosition(admin);
    if (userId && supabaseUser) {
      await insertActivity(supabaseUser, userId, {
        kind: "submission",
        title: "Listen & React submitted",
        detail: `${trackTitle} · ${consentLabel} · #${queuePosition} in line`,
      }).catch(() => undefined);
    }
  } catch (err) {
    return error(friendlyDbError(err), 500);
  }

  await sendOwnerCopy({
    replyTo: consent === "private" && email ? email : undefined,
    subject: `Listen & React · ${trackTitle} · ${consentLabel}`,
    text: formatOwnerBlock([
      "New Listen & React submission",
      "",
      `Artist: ${artistName}`,
      `Track: ${trackTitle}`,
      `Genre: ${genre || "—"}`,
      `Location: ${location || "—"}`,
      `Social: ${platform || "—"} ${handle || ""}`.trim(),
      `Track link: ${trackUrl || "—"}`,
      `Upload: ${file?.name ?? "none"}`,
      `R2 key: ${r2Key || "—"}`,
      `R2 url: ${r2Url || (r2Stubbed ? "(stubbed)" : "—")}`,
      `Consent: ${consentLabel}`,
      `Queue: #${queuePosition}`,
      `Receipt: ${submissionId}`,
      `Owner inbox: ${inbox}`,
      "",
      "About:",
      bio || "—",
    ]),
  }).catch(() => undefined);

  const receipt = queueReceiptMessage("Reaction", queuePosition, submissionId);
  const baseMessage =
    consent === "public"
      ? `${trackTitle} is in the react queue. ${receipt}. After review it can be featured on the map.`
      : `${trackTitle} is marked private. ${receipt}. It will not get a map pin.`;

  return Response.json({
    ok: true,
    consent,
    mapPin: consent === "public",
    persisted,
    id: submissionId,
    queuePosition,
    receipt,
    message: baseMessage,
  });
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

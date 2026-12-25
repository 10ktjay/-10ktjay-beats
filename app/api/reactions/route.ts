import { buildAttestation } from "@/lib/attestation";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { SHOUTOUT_PLATFORMS } from "@/lib/catalog";
import { isReactionGenre, isUniversalCategory } from "@/lib/community-options";
import { resolveLocationCoords } from "@/lib/geocode";
import { isEmail } from "@/lib/format";
import { friendlyDbError, parseCoordsFromBody, parseUploadedMedia } from "@/lib/media-upload";
import { validateExternalLink } from "@/lib/link-preview";
import { publicUrlForKey } from "@/lib/r2";
import { classifySafeUpload } from "@/lib/safe-upload";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox } from "@/lib/resend";
import { filesFromMedia, notifyUploadCopy } from "@/lib/upload-copy-email";
import { queueReceiptMessage, reactionQueuePosition } from "@/lib/hub-queue";
import { insertActivity, insertReaction } from "@/lib/supabase/studio";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

/**
 * JSON after optional direct R2 upload(s):
 * { artistName, trackTitle, genre, location, bio, platform, handle, trackUrl,
 *   consent, email, rightsCleared, lat?, lng?,
 *   trackKey?, trackUrlUploaded?, trackName?, trackMime?,
 *   media?: [{ type, url, r2_key, mime, name }] }
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "reactions", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const body = (await request.json().catch(() => null)) as {
    artistName?: string;
    trackTitle?: string;
    genre?: string;
    category?: string;
    location?: string;
    locationText?: string;
    bio?: string;
    platform?: string;
    handle?: string;
    trackUrl?: string;
    externalLink?: string;
    consent?: string;
    email?: string;
    rightsCleared?: boolean | string;
    lat?: number | null;
    lng?: number | null;
    trackKey?: string;
    trackUrlUploaded?: string;
    trackName?: string;
    trackMime?: string;
    media?: unknown;
  } | null;

  if (!body) return error("Invalid JSON body.");

  const artistName = String(body.artistName ?? "").trim();
  const trackTitle = String(body.trackTitle ?? "").trim();
  const genre = String(body.genre ?? "").trim();
  const category = String(body.category ?? "").trim();
  const location = String(body.location ?? body.locationText ?? "").trim();
  const bio = String(body.bio ?? "").trim();
  const platform = String(body.platform ?? "").trim();
  const handle = String(body.handle ?? "").trim();
  const trackUrl = String(body.trackUrl ?? body.externalLink ?? "").trim();
  const consent = String(body.consent ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const rightsCleared = body.rightsCleared === true || body.rightsCleared === "true";
  const trackKey = String(body.trackKey ?? "").trim();
  const trackName = String(body.trackName ?? "").trim();
  const trackMime = String(body.trackMime ?? "").trim();
  const formCoords = parseCoordsFromBody(body);
  const inbox = getBookingInbox();

  if (!artistName) return error("Add the artist name.");
  if (!trackTitle) return error("Add the track title.");
  if (category && !isUniversalCategory(category)) return error("Pick a category from the list.");
  if (genre && !isReactionGenre(genre)) return error("Pick a genre from the list.");
  if (platform && !SHOUTOUT_PLATFORMS.includes(platform as (typeof SHOUTOUT_PLATFORMS)[number])) {
    return error("Pick a shoutout platform from the list.");
  }
  if (trackUrl) {
    const preview = validateExternalLink(trackUrl);
    if (!preview.ok) return error(preview.error);
  }
  if (consent !== "public" && consent !== "private") return error("Choose a consent option.");
  if (consent === "private" && !isEmail(email)) return error("Private feedback needs an email.");
  if (!rightsCleared) {
    return error("Confirm you own or have cleared rights to the media you are submitting.");
  }
  if (trackKey && !trackKey.startsWith("reactions/") && !trackKey.startsWith("misc/")) {
    return error("trackKey must be under reactions/ or misc/.");
  }

  const consentLabel = consent === "public" ? "Public / Map" : "Private Email Feedback";

  const collected = parseUploadedMedia(body.media, trackUrl);
  if (collected.error) return error(collected.error);

  let r2Key: string | null = trackKey || null;
  let r2Url: string | null = null;
  if (trackKey) {
    r2Url =
      String(body.trackUrlUploaded ?? "").trim() || publicUrlForKey(trackKey) || `r2://${trackKey}`;
    if (!r2Url) {
      return error("[save] Track upload key/URL missing.", 503);
    }
    const safe = classifySafeUpload({ name: trackName || trackKey, type: trackMime });
    collected.media.unshift({
      type: safe.ok ? safe.kind : "audio",
      url: r2Url,
      r2_key: trackKey,
      mime: safe.ok ? safe.contentType : trackMime || null,
      name: trackName || null,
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
  const assetLabel = trackName || trackUrl || storedTrackUrl || trackTitle;
  const coords = await resolveLocationCoords({
    locationText: location,
    lat: formCoords.lat,
    lng: formCoords.lng,
  });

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

  if (!hasServiceRoleKey()) {
    return error("[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write reactions under RLS.", 503);
  }
  const admin = createServiceRoleClient();
  if (!admin) return error("[save] Studio desk is temporarily unavailable. Try again soon.", 503);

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
      focus: category || "",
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
    await sendOwnerAlert({
      kind: "reaction",
      subject: `New /react submission · ${trackTitle}`,
      text: `${artistName} submitted ${trackTitle}. Consent: ${consentLabel}.`,
    });
    queuePosition = await reactionQueuePosition(admin);
    if (userId && supabaseUser) {
      await insertActivity(supabaseUser, userId, {
        kind: "submission",
        title: "Listen & React submitted",
        detail: `${trackTitle} · ${consentLabel} · #${queuePosition} in line`,
      }).catch(() => undefined);
    }
  } catch (err) {
    return error(`[save] ${friendlyDbError(err)}`, 500);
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
      `Upload: ${trackName || (trackKey ? "uploaded" : "none")}`,
      `R2 key: ${r2Key || "—"}`,
      `R2 url: ${r2Url || "—"}`,
      `Consent: ${consentLabel}`,
      `Queue: #${queuePosition}`,
      `Receipt: ${submissionId}`,
      `Owner inbox: ${inbox}`,
      "",
      "About:",
      bio || "—",
    ]),
  }).catch(() => undefined);

  await notifyUploadCopy({
    kind: "Listen & React",
    subject: `Listen & React · ${trackTitle}`,
    replyTo: consent === "private" && email ? email : undefined,
    files: filesFromMedia(collected.media),
    lines: [
      `Artist: ${artistName}`,
      `Track: ${trackTitle}`,
      `Genre: ${genre || "—"}`,
      `Category: ${category || "—"}`,
      `Location: ${location || "—"}`,
      `Social: ${platform || "—"} ${handle || ""}`.trim(),
      `Email: ${email || "—"}`,
      `Consent: ${consentLabel}`,
      `Track link: ${trackUrl || "—"}`,
      `Queue: #${queuePosition}`,
      `Receipt: ${submissionId}`,
      `About: ${bio || "—"}`,
    ],
  });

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

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

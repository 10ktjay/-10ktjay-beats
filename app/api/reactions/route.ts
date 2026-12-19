import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { FEEDBACK_FOCUSES, GENRES, SHOUTOUT_PLATFORMS } from "@/lib/catalog";
import { geocodeLocation } from "@/lib/geocode";
import { isEmail, isHttpUrl } from "@/lib/format";
import { collectMediaFromForm } from "@/lib/media-upload";
import { uploadToR2 } from "@/lib/r2";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox } from "@/lib/resend";
import { insertActivity, insertReaction } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_FILE = 80 * 1024 * 1024;

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const form = await request.formData();
  const artistName = text(form, "artistName");
  const trackTitle = text(form, "trackTitle");
  const genre = text(form, "genre");
  const location = text(form, "location");
  const bio = text(form, "bio");
  const platform = text(form, "platform");
  const handle = text(form, "handle");
  const focus = text(form, "focus");
  const trackUrl = text(form, "trackUrl");
  const consent = text(form, "consent");
  const email = text(form, "email").toLowerCase();
  const rightsCleared = text(form, "rightsCleared") === "true";
  const upload = form.get("track");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  const inbox = getBookingInbox();

  if (artistName.length < 2) return error("Add the artist name.");
  if (trackTitle.length < 2) return error("Add the track title.");
  if (!GENRES.includes(genre)) return error("Pick a genre.");
  if (location.length < 2) return error("Add a city and state, or a city and country.");
  if (bio.length < 8 || bio.length > 240) return error("Keep the bio between 8 and 240 characters.");
  if (!SHOUTOUT_PLATFORMS.includes(platform as (typeof SHOUTOUT_PLATFORMS)[number])) {
    return error("Pick a shoutout platform.");
  }
  if (handle.length < 2) return error("Add the social handle.");
  if (!FEEDBACK_FOCUSES.includes(focus as (typeof FEEDBACK_FOCUSES)[number])) {
    return error("Pick a feedback focus.");
  }
  if (trackUrl && !isHttpUrl(trackUrl)) return error("Track links need to start with http:// or https://.");
  if (file && file.size > MAX_FILE) return error("File is over 80 MB. Paste a link instead.", 413);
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
    if (!uploaded.ok) {
      return error(`Could not store track upload: ${uploaded.error}`, 502);
    }
    r2Key = uploaded.key;
    r2Url = uploaded.url;
    r2Stubbed = uploaded.stubbed;
    collected.media.unshift({
      type: "audio",
      url: uploaded.url || `r2://${uploaded.key}`,
      r2_key: uploaded.key,
      mime: file.type,
      name: file.name,
    });
  }

  if (trackUrl) {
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
  const coords = await geocodeLocation(location);

  let persisted = false;
  const supabase = await createClientOrNull();
  let userId: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  const attestation = buildAttestation({
    emailOrUserId: userId ?? (email || artistName),
    filenameOrUrl: assetLabel,
    consentGranted: rightsCleared,
  });

  if (supabase) {
    try {
      await insertReaction(supabase, {
        userId,
        artistName,
        trackTitle,
        genre,
        location,
        bio,
        handle: `${platform}:${handle}`,
        focus,
        trackUrl: storedTrackUrl,
        consentPublic: consent === "public",
        email,
        attestation,
        mediaAttachments: collected.media,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      });
      persisted = true;
      if (userId) {
        await insertActivity(supabase, userId, {
          kind: "submission",
          title: "Listen & React submitted",
          detail: `${trackTitle} · ${consentLabel} · Queued`,
        }).catch(() => undefined);
      }
    } catch (err) {
      console.info("Reaction Supabase insert skipped:", err instanceof Error ? err.message : err);
    }
  }

  const mail = await sendOwnerCopy({
    replyTo: consent === "private" && email ? email : undefined,
    subject: `Listen & React · ${trackTitle} · ${consentLabel}`,
    text: formatOwnerBlock([
      "New Listen & React submission",
      "",
      `Artist: ${artistName}`,
      `Track: ${trackTitle}`,
      `Genre: ${genre}`,
      `Location: ${location}`,
      `Social: ${platform} ${handle}`,
      `Feedback focus: ${focus}`,
      `Track link: ${trackUrl || "—"}`,
      `Upload: ${file?.name ?? "none"}`,
      `R2 key: ${r2Key || "—"}`,
      `R2 url: ${r2Url || (r2Stubbed ? "(stubbed — no public URL)" : "—")}`,
      `Consent: ${consentLabel}`,
      `Private email: ${consent === "private" ? email : "—"}`,
      `Rights consent: ${rightsCleared ? "granted" : "missing"}`,
      `Attestation hash: ${attestation.attestation_hash}`,
      `Attested at: ${attestation.attested_at}`,
      "",
      "Bio:",
      bio,
      "",
      `Saved to Supabase: ${persisted ? "yes" : "no"}`,
      `Owner inbox mirror: ${inbox}`,
    ]),
  });

  const baseMessage = persisted
    ? consent === "public"
      ? `${trackTitle} is saved to the react queue with public consent. After review it can be featured on the map. Track it in Your studio → Submissions.`
      : `${trackTitle} is saved as private. It will not get a map pin. Feedback stays off the map.`
    : consent === "public"
      ? `${trackTitle} is in the react queue. After review it can be featured, and a map pin can be added.`
      : `${trackTitle} is marked private. It will not get a map pin. Feedback would go only to ${email}.`;

  const mailNote = mail.ok
    ? mail.stubbed
      ? " Studio email stubbed (Resend key missing)."
      : ` Studio notified at ${inbox}.`
    : ` Studio email failed (${mail.error}).`;

  const r2Note = file
    ? r2Stubbed
      ? " Track upload stubbed (R2 env incomplete)."
      : r2Key
        ? ` Track stored in R2 (${r2Key}).`
        : ""
    : "";

  return Response.json({
    ok: true,
    consent,
    mapPin: consent === "public",
    persisted,
    emailed: mail.ok && !mail.stubbed,
    r2Key,
    attestationHash: attestation.attestation_hash,
    attestedAt: attestation.attested_at,
    message: `${baseMessage}${mailNote}${r2Note}`,
  });
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

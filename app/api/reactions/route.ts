import { FEEDBACK_FOCUSES, GENRES, SHOUTOUT_PLATFORMS } from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";

const MAX_FILE = 30 * 1024 * 1024;

export async function POST(request: Request) {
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
  const upload = form.get("track");
  const file = upload instanceof File && upload.size > 0 ? upload : null;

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
  if (!file && !trackUrl) return error("Add a track URL or upload the song.");
  if (trackUrl && !isHttpUrl(trackUrl)) return error("Track links need to start with http:// or https://.");
  if (file && file.size > MAX_FILE) return error("File is over 30 MB. Paste a link instead.", 413);
  if (consent !== "public" && consent !== "private") return error("Choose a consent option.");
  if (consent === "private" && !isEmail(email)) return error("Private feedback needs an email.");

  const message =
    consent === "public"
      ? `${trackTitle} is in the react queue. After review it can be featured, and a map pin can be added. The file was not stored in this local build.`
      : `${trackTitle} is marked private. It will not get a map pin. Feedback would go only to ${email}. The file was not stored in this local build.`;

  return Response.json({
    ok: true,
    consent,
    mapPin: consent === "public",
    message,
  });
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

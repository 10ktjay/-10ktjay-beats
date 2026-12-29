import { extractR2Key, getSignedR2Url, R2_SIGNED_DOWNLOAD_TTL_SECONDS } from "@/lib/r2";

function asHttpUrl(value: string | null | undefined) {
  const raw = (value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    return "";
  }
  return "";
}

/** Owner download URL: signed R2 GET when a booking object exists, otherwise the pasted Drive/Dropbox/WeTransfer link. */
export async function resolveBookingDownloadUrl(input: {
  stemKey?: string | null;
  stemsUrl?: string | null;
  externalLink?: string | null;
}) {
  const key = (input.stemKey || extractR2Key(input.stemsUrl) || "").replace(/^\/+/, "");
  if (key.startsWith("bookings/")) {
    const signed = await getSignedR2Url(key, R2_SIGNED_DOWNLOAD_TTL_SECONDS);
    if (signed) return { url: signed, label: "R2 upload", key };
  }
  const external = asHttpUrl(input.externalLink) || asHttpUrl(input.stemsUrl);
  if (external) return { url: external, label: external, key: key || null };
  return { url: "", label: "", key: key || null };
}

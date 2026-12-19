import { isHttpUrl } from "@/lib/format";

export type LinkPlatform =
  | "YouTube"
  | "SoundCloud"
  | "Spotify"
  | "Apple Music"
  | "TikTok"
  | "Instagram"
  | "X / Twitter"
  | "Google Drive"
  | "Dropbox"
  | "WeTransfer"
  | "Link";

export type LinkPreview = {
  ok: true;
  url: string;
  platform: LinkPlatform;
  embedUrl: string | null;
  title: string;
};

export type LinkPreviewResult = LinkPreview | { ok: false; error: string };

export function validateExternalLink(raw: string): LinkPreviewResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Add a link." };
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
    return { ok: false, error: "That link type isn’t allowed. Use http:// or https:// only." };
  }
  if (!isHttpUrl(trimmed)) {
    return { ok: false, error: "Links need to start with http:// or https://." };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "That doesn’t look like a valid link." };
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const path = url.pathname;

  if (host === "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    const id = youtubeId(url);
    return {
      ok: true,
      url: trimmed,
      platform: "YouTube",
      embedUrl: id ? `https://www.youtube.com/embed/${id}` : null,
      title: "YouTube",
    };
  }
  if (host.endsWith("soundcloud.com")) {
    return {
      ok: true,
      url: trimmed,
      platform: "SoundCloud",
      embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(trimmed)}&color=%23C81D48&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=true`,
      title: "SoundCloud",
    };
  }
  if (host.endsWith("spotify.com") || host === "open.spotify.com") {
    const embed = spotifyEmbed(url);
    return { ok: true, url: trimmed, platform: "Spotify", embedUrl: embed, title: "Spotify" };
  }
  if (host.endsWith("music.apple.com")) {
    return {
      ok: true,
      url: trimmed,
      platform: "Apple Music",
      embedUrl: appleMusicEmbed(url),
      title: "Apple Music",
    };
  }
  if (host.endsWith("tiktok.com")) {
    return { ok: true, url: trimmed, platform: "TikTok", embedUrl: null, title: "TikTok" };
  }
  if (host.endsWith("instagram.com")) {
    return { ok: true, url: trimmed, platform: "Instagram", embedUrl: null, title: "Instagram" };
  }
  if (host === "x.com" || host.endsWith("twitter.com")) {
    return { ok: true, url: trimmed, platform: "X / Twitter", embedUrl: null, title: "X / Twitter" };
  }
  if (host.endsWith("drive.google.com") || host.endsWith("docs.google.com")) {
    return { ok: true, url: trimmed, platform: "Google Drive", embedUrl: null, title: "Google Drive" };
  }
  if (host.endsWith("dropbox.com") || host.endsWith("dropboxusercontent.com")) {
    return { ok: true, url: trimmed, platform: "Dropbox", embedUrl: null, title: "Dropbox" };
  }
  if (host.endsWith("wetransfer.com") || host.endsWith("we.tl")) {
    return { ok: true, url: trimmed, platform: "WeTransfer", embedUrl: null, title: "WeTransfer" };
  }

  return {
    ok: true,
    url: trimmed,
    platform: "Link",
    embedUrl: null,
    title: host || "External link",
  };
}

function youtubeId(url: URL) {
  if (url.hostname.replace(/^www\./, "") === "youtu.be") {
    return url.pathname.split("/").filter(Boolean)[0] || null;
  }
  const v = url.searchParams.get("v");
  if (v) return v;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") {
    return parts[1] || null;
  }
  return null;
}

function spotifyEmbed(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const kind = parts[0];
  const id = parts[1]?.split("?")[0];
  if (!kind || !id) return null;
  if (!["track", "album", "playlist", "episode", "show"].includes(kind)) return null;
  return `https://open.spotify.com/embed/${kind}/${id}`;
}

function appleMusicEmbed(url: URL) {
  // Apple Music embed uses music.apple.com paths with embed.music.apple.com
  try {
    const embed = new URL(url.toString());
    embed.hostname = "embed.music.apple.com";
    return embed.toString();
  } catch {
    return null;
  }
}

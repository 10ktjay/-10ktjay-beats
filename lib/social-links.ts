/** Strip tracking junk from Instagram / X profile URLs and normalize handles. */

export function cleanSocialUrl(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";

  // Bare handle → keep as @handle for display; callers may build URLs.
  if (/^@?[\w.]{1,30}$/.test(value) && !value.includes("/")) {
    return value.startsWith("@") ? value : `@${value}`;
  }

  try {
    const withProto = /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/\//, "")}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "instagram.com" || host === "instagr.am") {
      const parts = url.pathname.split("/").filter(Boolean);
      const user = parts[0] || "";
      if (!user || user === "p" || user === "reel" || user === "stories") return value;
      return `https://instagram.com/${user.replace(/^@/, "")}`;
    }

    if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
      const parts = url.pathname.split("/").filter(Boolean);
      const user = parts[0] || "";
      if (!user || ["i", "intent", "share", "home", "explore", "search"].includes(user.toLowerCase())) {
        return value;
      }
      return `https://x.com/${user.replace(/^@/, "")}`;
    }

    // Drop common tracking params on any social-ish URL.
    ["igsh", "igshid", "utm_source", "utm_medium", "utm_campaign", "utm_content", "s", "t", "ref_src", "ref_url"].forEach(
      (key) => url.searchParams.delete(key),
    );
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return value;
  }
}

export function socialHref(raw: string | null | undefined, network: "instagram" | "x"): string | null {
  const cleaned = cleanSocialUrl(raw);
  if (!cleaned) return null;
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  const handle = cleaned.replace(/^@/, "");
  if (!handle) return null;
  return network === "instagram" ? `https://instagram.com/${handle}` : `https://x.com/${handle}`;
}

export function socialLabel(raw: string | null | undefined): string {
  const cleaned = cleanSocialUrl(raw);
  if (!cleaned) return "";
  if (/^@/.test(cleaned)) return cleaned;
  try {
    const url = new URL(cleaned);
    const user = url.pathname.split("/").filter(Boolean)[0];
    return user ? `@${user}` : cleaned;
  } catch {
    return cleaned;
  }
}

export const PRO_SOCIETIES = ["BMI", "ASCAP", "SESAC", "GMR", "SOCAN", "PRS", "Other"] as const;
export type ProSociety = (typeof PRO_SOCIETIES)[number] | "";

export const CREATOR_ROLES = [
  { id: "artist", label: "Artist" },
  { id: "producer", label: "Producer" },
  { id: "both", label: "Artist & Producer" },
] as const;
export type CreatorRole = (typeof CREATOR_ROLES)[number]["id"] | "";

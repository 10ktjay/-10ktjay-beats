/** Canonical public site origin for production (custom domain). */
export const PRODUCTION_SITE_URL = "https://www.10kundergroundmix.com";

function stripTrailingSlash(url: string) {
  return url.replace(/\/$/, "");
}

/**
 * Absolute site origin for metadata, Stripe redirects, emails, sitemap, etc.
 * Prefers `NEXT_PUBLIC_SITE_URL`; falls back to the production custom domain
 * when running on Vercel production; otherwise uses the request host / localhost.
 */
export function getConfiguredSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return stripTrailingSlash(configured);

  if (process.env.VERCEL_ENV === "production") {
    return PRODUCTION_SITE_URL;
  }

  // Preview deployments: use the deployment host when env is unset.
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (process.env.VERCEL_ENV === "preview" && vercelUrl) {
    return stripTrailingSlash(
      vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`,
    );
  }

  // Local `next build` / offline production default → custom domain for metadata.
  if (process.env.NODE_ENV === "production" && !process.env.VERCEL_ENV) {
    return PRODUCTION_SITE_URL;
  }

  return "http://localhost:3000";
}

/** Request-aware origin (Stripe success/cancel URLs). */
export function getSiteUrl(request?: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return stripTrailingSlash(configured);

  if (request) {
    const origin = request.headers.get("origin");
    if (origin) return stripTrailingSlash(origin);
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || "https";
    if (host) {
      const hostname = host.split(",")[0]?.trim() || host;
      // Prefer custom domain over *.vercel.app when production default applies.
      if (
        process.env.VERCEL_ENV === "production" &&
        /\.vercel\.app$/i.test(hostname)
      ) {
        return PRODUCTION_SITE_URL;
      }
      return stripTrailingSlash(`${proto}://${hostname}`);
    }
  }

  return getConfiguredSiteUrl();
}

export function absoluteUrl(path = "/", request?: Request) {
  const base = getSiteUrl(request);
  if (!path || path === "/") return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

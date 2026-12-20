/** Parse recovery markers from the current browser URL (query + hash). */
export function readAuthCallbackFromLocation(href = typeof window !== "undefined" ? window.location.href : "") {
  if (!href) {
    return {
      code: null as string | null,
      tokenHash: null as string | null,
      type: null as string | null,
      isRecovery: false,
      hasAuthParams: false,
    };
  }

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return {
      code: null as string | null,
      tokenHash: null as string | null,
      type: null as string | null,
      isRecovery: false,
      hasAuthParams: false,
    };
  }

  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(hash);

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash") ?? hashParams.get("token_hash");
  const type = url.searchParams.get("type") ?? hashParams.get("type");
  const accessToken = hashParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token");

  // Hash recovery links always include type=recovery; PKCE often only has ?code=.
  const isRecovery = type === "recovery";
  const hasAuthParams = Boolean(code || tokenHash || accessToken || refreshToken);

  return { code, tokenHash, type, isRecovery, hasAuthParams };
}

/** Strip auth callback params from the address bar without a Next navigation. */
export function stripAuthParamsFromUrl(pathname = "/account") {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const keep = new URLSearchParams();
  for (const key of ["welcome"]) {
    const value = url.searchParams.get(key);
    if (value) keep.set(key, value);
  }
  const next = keep.toString() ? `${pathname}?${keep.toString()}` : pathname;
  window.history.replaceState({}, document.title, next);
}

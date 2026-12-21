export type LocationSuggestion = {
  label: string;
  lat: number;
  lng: number;
};

type NominatimHit = {
  lat?: string;
  lon?: string;
  display_name?: string;
  class?: string;
  type?: string;
  importance?: number;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    country?: string;
  };
};

/** Normalize free-text like "Atlanta GA" → "Atlanta, GA" for better Nominatim hits. */
export function normalizeLocationQuery(locationText: string): string {
  let query = locationText.trim().replace(/\s+/g, " ");
  if (!query) return "";
  // "Atlanta GA" / "Austin TX" → insert comma before 2-letter region codes
  query = query.replace(/\b([A-Za-z][A-Za-z.'’\-]+(?:\s+[A-Za-z][A-Za-z.'’\-]+)*)\s+([A-Z]{2})\b/g, "$1, $2");
  return query;
}

/** Resolve coords from explicit lat/lng or by geocoding city/state/country text. */
export async function resolveLocationCoords(input: {
  locationText?: string | null;
  lat?: number | null;
  lng?: number | null;
}): Promise<{ lat: number; lng: number; label?: string } | null> {
  if (
    typeof input.lat === "number" &&
    Number.isFinite(input.lat) &&
    typeof input.lng === "number" &&
    Number.isFinite(input.lng)
  ) {
    return { lat: input.lat, lng: input.lng };
  }
  const text = (input.locationText ?? "").trim();
  if (!text || text.toLowerCase() === "unknown" || text.toLowerCase() === "unspecified") {
    return null;
  }
  const hits = await searchLocations(text, 3);
  return hits[0] ? { lat: hits[0].lat, lng: hits[0].lng, label: hits[0].label } : null;
}

/** Best-effort city/region geocode via OpenStreetMap Nominatim. */
export async function geocodeLocation(
  locationText: string,
): Promise<{ lat: number; lng: number } | null> {
  const hits = await searchLocations(locationText, 3);
  return hits[0] ? { lat: hits[0].lat, lng: hits[0].lng } : null;
}

/** Debounce-friendly autocomplete via Nominatim (city / state / country). */
export async function searchLocations(
  locationText: string,
  limit = 6,
): Promise<LocationSuggestion[]> {
  const query = normalizeLocationQuery(locationText);
  if (query.length < 2) return [];

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(Math.min(Math.max(limit * 2, 4), 12)));
    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "10K-UNDERGROUNDMIX/1.0 (location autocomplete)",
      },
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as NominatimHit[];

    const ranked = [...data].sort((a, b) => placeRank(b) - placeRank(a));
    const seen = new Set<string>();
    const out: LocationSuggestion[] = [];
    for (const hit of ranked) {
      const lat = Number(hit.lat);
      const lng = Number(hit.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const label = formatSuggestionLabel(hit) || hit.display_name?.trim() || "";
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push({ label, lat, lng });
      if (out.length >= Math.min(Math.max(limit, 1), 8)) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Prefer settlements / admin places over buildings, roads, and POIs. */
function placeRank(hit: NominatimHit): number {
  const cls = (hit.class ?? "").toLowerCase();
  const type = (hit.type ?? "").toLowerCase();
  let score = typeof hit.importance === "number" ? hit.importance * 10 : 0;
  if (cls === "place") {
    if (type === "city") score += 100;
    else if (type === "town") score += 90;
    else if (type === "village" || type === "hamlet") score += 70;
    else if (type === "municipality" || type === "suburb") score += 60;
    else if (type === "state" || type === "region") score += 50;
    else if (type === "country") score += 40;
    else score += 30;
  } else if (cls === "boundary" && (type === "administrative" || type === "census")) {
    score += 55;
  } else {
    score -= 40;
  }
  return score;
}

function formatSuggestionLabel(hit: NominatimHit) {
  const city =
    hit.address?.city || hit.address?.town || hit.address?.village || hit.address?.municipality;
  const state = hit.address?.state;
  const country = hit.address?.country;
  const parts = [city, state, country].filter(Boolean);
  if (parts.length >= 2) return parts.join(", ");
  if (parts.length === 1 && country && parts[0] !== country) return `${parts[0]}, ${country}`;
  return hit.display_name?.split(",").slice(0, 3).join(",").trim() || "";
}

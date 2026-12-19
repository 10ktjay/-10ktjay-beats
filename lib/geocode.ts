export type LocationSuggestion = {
  label: string;
  lat: number;
  lng: number;
};

/** Best-effort city/region geocode via OpenStreetMap Nominatim. */
export async function geocodeLocation(
  locationText: string,
): Promise<{ lat: number; lng: number } | null> {
  const hits = await searchLocations(locationText, 1);
  return hits[0] ? { lat: hits[0].lat, lng: hits[0].lng } : null;
}

/** Debounce-friendly autocomplete via Nominatim (city / state / country). */
export async function searchLocations(
  locationText: string,
  limit = 6,
): Promise<LocationSuggestion[]> {
  const query = locationText.trim();
  if (query.length < 2) return [];

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 8)));
    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "10K-UNDERGROUNDMIX/1.0 (location autocomplete)",
      },
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        state?: string;
        country?: string;
      };
    }>;

    const seen = new Set<string>();
    const out: LocationSuggestion[] = [];
    for (const hit of data) {
      const lat = Number(hit.lat);
      const lng = Number(hit.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const label = formatSuggestionLabel(hit) || hit.display_name?.trim() || "";
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push({ label, lat, lng });
    }
    return out;
  } catch {
    return [];
  }
}

function formatSuggestionLabel(hit: {
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}) {
  const city = hit.address?.city || hit.address?.town || hit.address?.village;
  const state = hit.address?.state;
  const country = hit.address?.country;
  const parts = [city, state, country].filter(Boolean);
  if (parts.length >= 2) return parts.join(", ");
  return hit.display_name?.split(",").slice(0, 3).join(",").trim() || "";
}

/** Best-effort city/region geocode via OpenStreetMap Nominatim. */
export async function geocodeLocation(
  locationText: string,
): Promise<{ lat: number; lng: number } | null> {
  const query = locationText.trim();
  if (query.length < 2) return null;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "1");
    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "10K-UNDERGROUNDMIX/1.0 (stories map)",
      },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Array<{ lat?: string; lon?: string }>;
    const hit = data[0];
    if (!hit?.lat || !hit?.lon) return null;
    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}

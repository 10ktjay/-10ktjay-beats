import { searchLocations } from "@/lib/geocode";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "location", 30, 60 * 1000);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  if (q.length < 2) return Response.json({ ok: true, suggestions: [] });

  try {
    const suggestions = await searchLocations(q, 6);
    return Response.json({ ok: true, suggestions });
  } catch (err) {
    console.error("[location:suggest]", err instanceof Error ? err.message : err);
    return Response.json({ ok: true, suggestions: [] });
  }
}

import { searchLocations } from "@/lib/geocode";

export async function GET(request: Request) {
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

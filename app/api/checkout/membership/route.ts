import { PATREON_URL } from "@/lib/community";

/** Paid site membership checkout is gone. Community tiers live on Patreon. */
export async function GET() {
  return Response.redirect(PATREON_URL, 302);
}

export async function POST() {
  return Response.json(
    {
      ok: false,
      gone: true,
      url: PATREON_URL,
      error: "Paid memberships moved to Patreon.",
    },
    { status: 410 },
  );
}

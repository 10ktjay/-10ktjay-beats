import { isEmail } from "@/lib/format";
import { readFreeMasterClaim } from "@/lib/instant-master-jobs";
import { normalizeEmail } from "@/lib/instant-master";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "master-perk", 12, 60 * 60 * 1000);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  if (!isEmail(email)) return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });

  const existing = await readFreeMasterClaim(email);
  if (!existing) {
    return Response.json({
      ok: true,
      granted: false,
      claimed: false,
      message: "Join the newsletter to unlock 1 free Instant AI Master.",
    });
  }
  if (existing.status === "granted" || existing.status === "failed") {
    return Response.json({ ok: true, granted: true, claimed: false, status: existing.status });
  }
  return Response.json({
    ok: true,
    granted: true,
    claimed: true,
    status: existing.status,
    jobId: existing.job_id,
    message: "This email already used its 1 free Instant AI Master.",
  });
}


import { isEmail } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import { upsertSubscriber } from "@/lib/newsletter-subscribers";
import { extractR2Key, getSignedR2Url, publicUrlForKey, R2_SIGNED_DOWNLOAD_TTL_SECONDS } from "@/lib/r2";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { isPubliclyUnavailable } from "@/lib/visibility";

function metaNumber(meta: Record<string, unknown>, key: string) {
  const n = typeof meta[key] === "number" ? meta[key] : Number(meta[key]);
  return Number.isFinite(n) ? Number(n) : NaN;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "freebie", 8, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    uploadId?: unknown;
    name?: unknown;
    email?: unknown;
  } | null;

  const uploadId = typeof body?.uploadId === "string" ? body.uploadId.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!uploadId) return Response.json({ ok: false, error: "Missing pack id." }, { status: 400 });
  if (name.length < 2) return Response.json({ ok: false, error: "Add your name." }, { status: 400 });
  if (!isEmail(email)) return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Catalog unavailable." }, { status: 503 });

  const { data: row, error } = await admin
    .from("uploads")
    .select("id,kind,title,metadata,r2_key,status,is_hidden,hidden_at,deleted_at")
    .eq("id", uploadId)
    .eq("status", "published")
    .maybeSingle();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (!row || isPubliclyUnavailable(row) || (row.kind !== "pack" && row.kind !== "vault")) {
    return Response.json({ ok: false, error: "Freebie not found." }, { status: 404 });
  }

  const meta =
    row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
  const isFreebie = meta.is_freebie === true || meta.freebie === true;
  const price = metaNumber(meta, "price");
  const priceBasic = metaNumber(meta, "price_basic");
  const effective =
    Number.isFinite(price) ? price : Number.isFinite(priceBasic) ? priceBasic : NaN;
  const isZero = !Number.isFinite(effective) || effective <= 0;

  if (!isFreebie || !isZero) {
    return Response.json(
      { ok: false, error: "This download is not a free lead magnet." },
      { status: 403 },
    );
  }

  const saved = await upsertSubscriber(email, `freebie:${row.id}`);
  if (!saved.ok) {
    console.error("[freebie:subscribe]", saved.error);
  }

  const fileKey =
    (typeof meta.file_r2_key === "string" && meta.file_r2_key) ||
    row.r2_key ||
    extractR2Key(typeof meta.file_url === "string" ? meta.file_url : null);

  if (!fileKey) {
    return Response.json({ ok: false, error: "Download file is not ready yet." }, { status: 404 });
  }

  const signed =
    (await getSignedR2Url(fileKey, R2_SIGNED_DOWNLOAD_TTL_SECONDS)) || publicUrlForKey(fileKey);
  if (!signed) {
    return Response.json(
      {
        ok: false,
        error: "Could not unlock download (R2 not configured). Try again later.",
      },
      { status: 503 },
    );
  }

  console.info("[freebie:claim]", {
    uploadId: row.id,
    title: row.title,
    email,
    name,
  });

  return Response.json({
    ok: true,
    title: row.title,
    downloadUrl: signed,
    message: `Thanks ${name} — you're on the list. Your download is ready.`,
  });
}

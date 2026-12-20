"use client";

import type { R2Folder } from "@/lib/r2";

export type DirectUploadResult = {
  key: string;
  url: string;
  contentType: string;
};

/** Format API/R2 failures with HTTP status for user-facing banners. */
export function formatHttpError(
  response: Response,
  data: { error?: string; message?: string } | null,
  fallback: string,
) {
  const detail = data?.error || data?.message || response.statusText || fallback;
  return `HTTP ${response.status}: ${detail}`;
}

async function readJson(response: Response) {
  return (await response.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    message?: string;
    uploadUrl?: string;
    key?: string;
    publicUrl?: string | null;
    contentType?: string;
  } | null;
}

/**
 * Upload a file straight to Cloudflare R2 via a server-issued presigned PUT.
 * Avoids Vercel’s ~4.5MB request body limit on FormData → Next.js → R2.
 * Errors name the failing step: [presign], [R2 PUT], or missing public URL.
 */
export async function uploadFileDirectToR2(
  file: File,
  folder: R2Folder,
  options?: { presignPath?: string },
): Promise<DirectUploadResult> {
  const contentType = file.type || "application/octet-stream";
  const presignPath = options?.presignPath ?? "/api/r2/presign";

  let presignRes: Response;
  try {
    presignRes = await fetch(presignPath, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        folder,
        filename: file.name || "upload.bin",
        contentType,
        size: file.size,
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "network error";
    throw new Error(`[presign] Network failure — ${detail}`);
  }

  const presign = await readJson(presignRes);
  if (!presignRes.ok || !presign?.ok || !presign.uploadUrl || !presign.key) {
    throw new Error(
      `[presign] ${formatHttpError(presignRes, presign, "Could not get R2 upload URL.")}`,
    );
  }

  let putRes: Response;
  try {
    putRes = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": presign.contentType || contentType },
      body: file,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "network error";
    throw new Error(
      `[R2 PUT] Network/CORS failure — ${detail}. Allow https://www.10kundergroundmix.com and https://10kundergroundmix.com on the R2 bucket CORS policy.`,
    );
  }

  if (!putRes.ok) {
    const text = await putRes.text().catch(() => "");
    throw new Error(
      `[R2 PUT] HTTP ${putRes.status}${text ? ` — ${text.slice(0, 200)}` : ""}. Check R2 CORS for apex + www, Content-Type match, and bucket credentials.`,
    );
  }

  const url = (presign.publicUrl || "").trim();
  if (!url) {
    throw new Error(
      "[R2 PUT] Upload succeeded but public URL is missing. Set NEXT_PUBLIC_R2_PUBLIC_URL or R2_PUBLIC_URL on Vercel Production.",
    );
  }

  return {
    key: presign.key,
    url,
    contentType: presign.contentType || contentType,
  };
}

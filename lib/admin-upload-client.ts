"use client";

import type { R2Folder } from "@/lib/r2";

export type DirectUploadResult = {
  key: string;
  url: string;
  contentType: string;
};

/** Format API/R2 failures with HTTP status for owner-facing banners. */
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
 */
export async function uploadFileDirectToR2(
  file: File,
  folder: R2Folder,
): Promise<DirectUploadResult> {
  const contentType = file.type || "application/octet-stream";
  const presignRes = await fetch("/api/admin/r2/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      folder,
      filename: file.name || "upload.bin",
      contentType,
      size: file.size,
    }),
  });
  const presign = await readJson(presignRes);
  if (!presignRes.ok || !presign?.ok || !presign.uploadUrl || !presign.key) {
    throw new Error(formatHttpError(presignRes, presign, "Could not get R2 upload URL."));
  }

  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": presign.contentType || contentType },
    body: file,
  });
  if (!putRes.ok) {
    const text = await putRes.text().catch(() => "");
    throw new Error(
      `HTTP ${putRes.status}: R2 PUT failed${text ? ` — ${text.slice(0, 200)}` : ""}. Check R2 CORS for www.10kundergroundmix.com.`,
    );
  }

  const url = (presign.publicUrl || "").trim();
  if (!url) {
    throw new Error(
      "HTTP 503: R2 upload succeeded but public URL is missing. Set NEXT_PUBLIC_R2_PUBLIC_URL or R2_PUBLIC_URL on Vercel.",
    );
  }

  return {
    key: presign.key,
    url,
    contentType: presign.contentType || contentType,
  };
}

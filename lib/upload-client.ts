"use client";

import type { R2Folder } from "@/lib/r2";

/** Keep in sync with `R2_MULTIPART_THRESHOLD_BYTES` in lib/r2.ts (client cannot import server crypto). */
export const CLIENT_MULTIPART_THRESHOLD_BYTES = 100 * 1024 * 1024;

export type DirectUploadResult = {
  key: string;
  url: string;
  contentType: string;
  mode: "put" | "multipart";
};

export type UploadProgress = {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  mode: "put" | "multipart";
  partNumber?: number;
  partCount?: number;
};

export type UploadFileOptions = {
  presignPath?: string;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  /** Force multipart even under the threshold (admin testing). */
  forceMultipart?: boolean;
  /** Book Me files use a single presigned PUT so guests never hit admin multipart routes. */
  skipMultipart?: boolean;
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
  return (await response.json().catch(() => null)) as Record<string, unknown> | null;
}

function asErrorPayload(data: Record<string, unknown> | null) {
  return {
    error: typeof data?.error === "string" ? data.error : undefined,
    message: typeof data?.message === "string" ? data.message : undefined,
  };
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException("Upload aborted", "AbortError");
  }
}

async function abortMultipartSession(key: string, uploadId: string, folder: R2Folder) {
  try {
    await fetch("/api/admin/r2/multipart/abort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, uploadId, folder }),
      keepalive: true,
    });
  } catch {
    /* best-effort cleanup */
  }
}

async function putWithRetry(
  url: string,
  body: Blob,
  contentType: string | undefined,
  signal: AbortSignal | undefined,
  attempts = 3,
): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    throwIfAborted(signal);
    try {
      const headers: HeadersInit = {};
      if (contentType) headers["Content-Type"] = contentType;
      const res = await fetch(url, { method: "PUT", headers, body, signal });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error("Part upload failed after retries.");
}

function etagFromResponse(res: Response) {
  const raw = res.headers.get("etag") || res.headers.get("ETag") || "";
  return raw.replace(/^"+|"+$/g, "").trim();
}

async function uploadSinglePut(
  file: File,
  folder: R2Folder,
  options?: UploadFileOptions,
): Promise<DirectUploadResult> {
  const contentType = file.type || "application/octet-stream";
  const presignPath = options?.presignPath ?? "/api/r2/presign";
  options?.onProgress?.({
    percent: 0,
    loadedBytes: 0,
    totalBytes: file.size,
    mode: "put",
  });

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
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    const detail = err instanceof Error ? err.message : "network error";
    throw new Error(`[presign] Network failure — ${detail}`);
  }

  const presign = await readJson(presignRes);
  const uploadUrl = typeof presign?.uploadUrl === "string" ? presign.uploadUrl : "";
  const key = typeof presign?.key === "string" ? presign.key : "";
  const publicUrl = typeof presign?.publicUrl === "string" ? presign.publicUrl.trim() : "";
  const signedType =
    typeof presign?.contentType === "string" ? presign.contentType : contentType;

  if (!presignRes.ok || !presign?.ok || !uploadUrl || !key) {
    throw new Error(
      `[presign] ${formatHttpError(presignRes, asErrorPayload(presign), "Could not get R2 upload URL.")}`,
    );
  }

  let putRes: Response;
  try {
    putRes = await putWithRetry(uploadUrl, file, signedType, options?.signal);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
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

  // Allowlisted prefixes get `/api/media/...`; private masters use an r2:// key ref.
  const url = publicUrl || (key ? `r2://${key}` : "");
  if (!url) {
    throw new Error("[R2 PUT] Upload succeeded but object key/URL is missing.");
  }

  options?.onProgress?.({
    percent: 100,
    loadedBytes: file.size,
    totalBytes: file.size,
    mode: "put",
  });

  return { key, url, contentType: signedType, mode: "put" };
}

async function uploadMultipart(
  file: File,
  folder: R2Folder,
  options?: UploadFileOptions,
): Promise<DirectUploadResult> {
  const contentType = file.type || "application/octet-stream";
  options?.onProgress?.({
    percent: 0,
    loadedBytes: 0,
    totalBytes: file.size,
    mode: "multipart",
  });

  let initRes: Response;
  try {
    initRes = await fetch("/api/admin/r2/multipart/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        folder,
        filename: file.name || "upload.bin",
        contentType,
        size: file.size,
      }),
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    const detail = err instanceof Error ? err.message : "network error";
    throw new Error(`[multipart:init] Network failure — ${detail}`);
  }

  const init = await readJson(initRes);
  const key = typeof init?.key === "string" ? init.key : "";
  const uploadId = typeof init?.uploadId === "string" ? init.uploadId : "";
  const partSize = typeof init?.partSize === "number" ? init.partSize : 16 * 1024 * 1024;
  const partCount = typeof init?.partCount === "number" ? init.partCount : 0;
  let publicUrl = typeof init?.publicUrl === "string" ? init.publicUrl.trim() : "";
  const signedType = typeof init?.contentType === "string" ? init.contentType : contentType;

  if (!initRes.ok || !init?.ok || !key || !uploadId || partCount < 1) {
    throw new Error(
      `[multipart:init] ${formatHttpError(initRes, asErrorPayload(init), "Could not start multipart upload.")}`,
    );
  }

  const completed: { partNumber: number; etag: string }[] = [];
  let loadedBytes = 0;

  const cleanup = async () => {
    await abortMultipartSession(key, uploadId, folder);
  };

  const onAbort = () => {
    void cleanup();
  };
  options?.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const concurrency = 4;
    let nextPart = 1;

    async function worker() {
      while (nextPart <= partCount) {
        throwIfAborted(options?.signal);
        const partNumber = nextPart++;
        const start = (partNumber - 1) * partSize;
        const end = Math.min(file.size, start + partSize);
        const blob = file.slice(start, end);

        const signRes = await fetch("/api/admin/r2/multipart/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, uploadId, folder, partNumbers: [partNumber] }),
          signal: options?.signal,
        });
        const sign = await readJson(signRes);
        const parts = Array.isArray(sign?.parts) ? sign.parts : [];
        const uploadUrl =
          parts.length > 0 && typeof (parts[0] as { uploadUrl?: string }).uploadUrl === "string"
            ? (parts[0] as { uploadUrl: string }).uploadUrl
            : "";
        if (!signRes.ok || !sign?.ok || !uploadUrl) {
          throw new Error(
            `[multipart:sign] ${formatHttpError(signRes, asErrorPayload(sign), `Could not sign part ${partNumber}.`)}`,
          );
        }

        const putRes = await putWithRetry(uploadUrl, blob, undefined, options?.signal);
        if (!putRes.ok) {
          const text = await putRes.text().catch(() => "");
          throw new Error(
            `[multipart:part ${partNumber}] HTTP ${putRes.status}${text ? ` — ${text.slice(0, 160)}` : ""}. Ensure R2 CORS ExposeHeaders includes ETag for apex + www.`,
          );
        }

        const etag = etagFromResponse(putRes);
        if (!etag) {
          throw new Error(
            `[multipart:part ${partNumber}] Missing ETag in response. Set R2 CORS ExposeHeaders to include ETag for https://www.10kundergroundmix.com and https://10kundergroundmix.com.`,
          );
        }

        completed.push({ partNumber, etag });
        loadedBytes += blob.size;
        const percent = Math.min(99, Math.round((loadedBytes / file.size) * 100));
        options?.onProgress?.({
          percent,
          loadedBytes,
          totalBytes: file.size,
          mode: "multipart",
          partNumber,
          partCount,
        });
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, partCount) }, () => worker()));

    throwIfAborted(options?.signal);

    const completeRes = await fetch("/api/admin/r2/multipart/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key,
        uploadId,
        folder,
        parts: completed.sort((a, b) => a.partNumber - b.partNumber),
      }),
      signal: options?.signal,
    });
    const complete = await readJson(completeRes);
    if (!completeRes.ok || !complete?.ok) {
      throw new Error(
        `[multipart:complete] ${formatHttpError(completeRes, asErrorPayload(complete), "Could not finalize multipart upload.")}`,
      );
    }
    if (typeof complete.publicUrl === "string" && complete.publicUrl.trim()) {
      publicUrl = complete.publicUrl.trim();
    }
    const url = publicUrl || (key ? `r2://${key}` : "");
    if (!url) {
      throw new Error("[multipart:complete] Upload finalized but object key/URL is missing.");
    }

    options?.onProgress?.({
      percent: 100,
      loadedBytes: file.size,
      totalBytes: file.size,
      mode: "multipart",
      partCount,
    });

    return { key, url, contentType: signedType, mode: "multipart" };
  } catch (err) {
    await cleanup();
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("[multipart] Upload cancelled — multipart session aborted.");
    }
    throw err;
  } finally {
    options?.signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * Upload a file straight to Cloudflare R2.
 * Uses a single presigned PUT under ~100 MB; switches to multipart for larger admin files.
 */
export async function uploadFileDirectToR2(
  file: File,
  folder: R2Folder,
  options?: UploadFileOptions,
): Promise<DirectUploadResult> {
  throwIfAborted(options?.signal);
  const useMultipart =
    options?.skipMultipart !== true &&
    (options?.forceMultipart === true || file.size >= CLIENT_MULTIPART_THRESHOLD_BYTES);

  if (useMultipart) {
    return uploadMultipart(file, folder, options);
  }
  return uploadSinglePut(file, folder, options);
}

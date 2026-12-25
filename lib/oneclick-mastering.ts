/** Server-only One Click Mastering relay. Never import this from client components. */

export type OneClickMaster = {
  id: string;
  status: "processing" | "done" | "failed";
  fileName: string | null;
  downloadUrl: string | null;
  error: { code?: string; message?: string } | null;
};

function apiBase() {
  const raw = process.env.ONECLICKMASTERING_API_URL?.trim() || "";
  return raw.replace(/\/+$/, "");
}

function apiKey() {
  return process.env.ONECLICKMASTERING_API_KEY?.trim() || "";
}

export function isOneClickMasteringConfigured() {
  return Boolean(apiBase() && apiKey());
}

function authHeaders(extra?: Record<string, string>) {
  const key = apiKey();
  return {
    Authorization: `Bearer ${key}`,
    "x-api-key": key,
    ...(extra ?? {}),
  };
}

function mastersUrl(path = "") {
  return `${apiBase()}${path.startsWith("/") ? path : `/${path}`}`;
}

function parseError(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: { message?: string; hint?: string } }).error;
    if (error?.message) return error.hint ? `${error.message} ${error.hint}` : error.message;
  }
  return fallback;
}

function asMaster(payload: unknown): OneClickMaster | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : "";
  const status = row.status === "done" || row.status === "failed" || row.status === "processing" ? row.status : null;
  if (!id || !status) return null;
  const error =
    row.error && typeof row.error === "object"
      ? (row.error as { code?: string; message?: string })
      : null;
  return {
    id,
    status,
    fileName: typeof row.fileName === "string" ? row.fileName : null,
    downloadUrl: typeof row.downloadUrl === "string" ? row.downloadUrl : null,
    error,
  };
}

async function readJson(response: Response) {
  return (await response.json().catch(() => null)) as unknown;
}

export async function startOneClickMaster(input: {
  bytes: Buffer;
  fileName: string;
  contentType: string;
  idempotencyKey: string;
}): Promise<{ ok: true; master: OneClickMaster } | { ok: false; error: string }> {
  if (!isOneClickMasteringConfigured()) {
    return { ok: false, error: "Instant AI Master is not configured on the server." };
  }

  try {
    if (input.bytes.byteLength <= 4 * 1024 * 1024) {
      const form = new FormData();
      form.set("audio", new Blob([new Uint8Array(input.bytes)], { type: input.contentType || "application/octet-stream" }), input.fileName);
      form.set("preset", "auto-master");
      form.set("mode", "song");
      form.set("fileName", input.fileName);
      const response = await fetch(mastersUrl("/masters"), {
        method: "POST",
        headers: {
          ...authHeaders({ "Idempotency-Key": input.idempotencyKey }),
        },
        body: form,
      });
      const payload = await readJson(response);
      const master = asMaster(payload);
      if (!response.ok || !master) {
        return { ok: false, error: parseError(payload, `Mastering start failed (${response.status}).`) };
      }
      return { ok: true, master };
    }

    const ticketRes = await fetch(mastersUrl("/uploads"), {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ fileName: input.fileName, size: input.bytes.byteLength }),
    });
    const ticket = (await readJson(ticketRes)) as {
      uploadId?: string;
      uploadUrl?: string;
      method?: string;
      headers?: Record<string, string>;
    } | null;
    if (!ticketRes.ok || !ticket?.uploadId || !ticket.uploadUrl) {
      return { ok: false, error: parseError(ticket, `Could not start mastering upload (${ticketRes.status}).`) };
    }

    const putHeaders = { ...(ticket.headers ?? {}) };
    if (!putHeaders["Content-Type"] && !putHeaders["content-type"]) {
      putHeaders["Content-Type"] = input.contentType || "application/octet-stream";
    }
    const putRes = await fetch(ticket.uploadUrl, {
      method: ticket.method || "PUT",
      headers: putHeaders,
      body: new Uint8Array(input.bytes),
    });
    if (!putRes.ok) {
      return { ok: false, error: `Mastering upload failed (${putRes.status}).` };
    }

    const startRes = await fetch(mastersUrl("/masters"), {
      method: "POST",
      headers: authHeaders({
        "Content-Type": "application/json",
        "Idempotency-Key": input.idempotencyKey,
      }),
      body: JSON.stringify({
        uploadId: ticket.uploadId,
        preset: "auto-master",
        mode: "song",
        fileName: input.fileName,
      }),
    });
    const payload = await readJson(startRes);
    const master = asMaster(payload);
    if (!startRes.ok || !master) {
      return { ok: false, error: parseError(payload, `Mastering start failed (${startRes.status}).`) };
    }
    return { ok: true, master };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Mastering request failed." };
  }
}

export async function pollOneClickMaster(
  id: string,
): Promise<{ ok: true; master: OneClickMaster } | { ok: false; error: string }> {
  if (!isOneClickMasteringConfigured()) {
    return { ok: false, error: "Instant AI Master is not configured on the server." };
  }
  try {
    const response = await fetch(mastersUrl(`/masters/${encodeURIComponent(id)}`), {
      method: "GET",
      headers: authHeaders(),
      cache: "no-store",
    });
    const payload = await readJson(response);
    const master = asMaster(payload);
    if (!response.ok || !master) {
      return { ok: false, error: parseError(payload, `Could not poll mastering job (${response.status}).`) };
    }
    return { ok: true, master };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Mastering poll failed." };
  }
}

export async function waitForOneClickMaster(
  id: string,
  options?: { timeoutMs?: number; intervalMs?: number },
): Promise<{ ok: true; master: OneClickMaster } | { ok: false; error: string; master?: OneClickMaster }> {
  const timeoutMs = options?.timeoutMs ?? 50_000;
  const intervalMs = options?.intervalMs ?? 3000;
  const started = Date.now();
  let last: OneClickMaster | undefined;
  while (Date.now() - started < timeoutMs) {
    const polled = await pollOneClickMaster(id);
    if (!polled.ok) return polled;
    last = polled.master;
    if (polled.master.status === "done") return polled;
    if (polled.master.status === "failed") {
      return {
        ok: false,
        error: polled.master.error?.message || "Mastering render failed.",
        master: polled.master,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return { ok: false, error: "Mastering is still processing.", master: last };
}

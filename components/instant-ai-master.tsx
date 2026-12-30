"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type FormEvent } from "react";
import { InstantMasterAb } from "@/components/instant-master-ab";
import { ObsidianNeumorphicCard } from "@/components/ObsidianNeumorphicCard";
import { Banner, inputClass, primaryButton } from "@/components/ui";
import {
  INSTANT_MASTER_MAX_BYTES,
  INSTANT_MASTER_PRICE_USD,
} from "@/lib/instant-master-public";
import { cx, isEmail, money } from "@/lib/format";
import { addonPrice } from "@/lib/studio/config";
import { AddonBadges, AddonMeta } from "@/components/studio/shared";
import { useStudioConfig } from "@/components/studio/use-studio-config";

type JobStatus = {
  status?: string;
  error?: string | null;
  downloadUrl?: string | null;
  rawUrl?: string | null;
  masterUrl?: string | null;
};

const CREDIT_KEY = "10k-free-master-email";

function subscribeCreditEmail(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function readCreditEmail() {
  try {
    return window.localStorage.getItem(CREDIT_KEY) || "";
  } catch {
    return "";
  }
}

export function InstantAiMaster({
  compact = false,
  onJobReady,
  initialJobId = "",
  addonPriceUsd,
}: {
  addonPriceUsd?: number;
  compact?: boolean;
  onJobReady?: (jobId: string) => void;
  initialJobId?: string;
}) {
  const queryJob = initialJobId;
  const offer = useStudioConfig().addons["ai-master"];
  const price = addonPriceUsd ?? addonPrice(offer, INSTANT_MASTER_PRICE_USD);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const storedEmail = useSyncExternalStore(subscribeCreditEmail, readCreditEmail, () => "");
  const [emailEdit, setEmailEdit] = useState<string | null>(null);
  const email = emailEdit ?? storedEmail;
  const [honeypot, setHoneypot] = useState("");
  const [jobId, setJobId] = useState(queryJob);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [dragOver, setDragOver] = useState(false);

  if (queryJob && queryJob !== jobId) {
    setJobId(queryJob);
  }

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let timer = 0;
    const poll = async () => {
      try {
        const response = await fetch(`/api/master/status?jobId=${encodeURIComponent(jobId)}`, { cache: "no-store" });
        const data = (await response.json().catch(() => null)) as JobStatus & { ok?: boolean; error?: string } | null;
        if (!active || !data) return;
        setStatus(data);
        if (data.status === "ready" || data.status === "failed") return;
        timer = window.setTimeout(poll, 3000);
      } catch {
        if (active) timer = window.setTimeout(poll, 4000);
      }
    };
    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [jobId]);

  function pickFile(next: File | null) {
    setError("");
    setNote("");
    if (!next) {
      setFile(null);
      return;
    }
    if (next.size > INSTANT_MASTER_MAX_BYTES) {
      setError(`File too large. Max ${Math.round(INSTANT_MASTER_MAX_BYTES / (1024 * 1024))} MB.`);
      return;
    }
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    pickFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function uploadAndRegister(kind: "paid" | "free" | "addon") {
    if (!file) throw new Error("Drop a mix to master.");
    const presignRes = await fetch("/api/master/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type,
        size: file.size,
        company: honeypot,
      }),
    });
    const presign = (await presignRes.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      uploadUrl?: string;
      key?: string;
      contentType?: string;
    } | null;
    if (!presignRes.ok || !presign?.ok || !presign.uploadUrl || !presign.key) {
      throw new Error(presign?.error || "Could not start the upload.");
    }
    const put = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": presign.contentType || file.type || "application/octet-stream" },
      body: file,
    });
    if (!put.ok) throw new Error("Upload to storage failed. Check R2 CORS and try again.");

    const registerRes = await fetch("/api/master/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: presign.key,
        filename: file.name,
        contentType: presign.contentType || file.type,
        size: file.size,
        email,
        kind,
        company: honeypot,
      }),
    });
    const registered = (await registerRes.json().catch(() => null)) as { ok?: boolean; error?: string; jobId?: string } | null;
    if (!registerRes.ok || !registered?.ok || !registered.jobId) {
      throw new Error(registered?.error || "Could not save the mastering job.");
    }
    setJobId(registered.jobId);
    onJobReady?.(registered.jobId);
    return { jobId: registered.jobId, key: presign.key };
  }

  async function onPaid(event?: FormEvent) {
    event?.preventDefault();
    setError("");
    setNote("");
    if (!isEmail(email)) {
      setError("Enter a valid email for the download link.");
      return;
    }
    setPending(true);
    try {
      const uploaded = jobId ? { jobId } : await uploadAndRegister(compact ? "addon" : "paid");
      const response = await fetch("/api/master/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: uploaded.jobId, email, company: honeypot }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; url?: string } | null;
      if (!response.ok || !data?.ok || !data.url) {
        setError(data?.error || "Checkout failed.");
        return;
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Instant AI Master.");
    } finally {
      setPending(false);
    }
  }

  async function onFree(event?: FormEvent) {
    event?.preventDefault();
    setError("");
    setNote("");
    if (!isEmail(email)) {
      setError("Enter the newsletter email that unlocked the free master.");
      return;
    }
    setPending(true);
    try {
      try {
        window.localStorage.setItem(CREDIT_KEY, email.trim().toLowerCase());
      } catch {
        /* ignore */
      }
      const uploaded = jobId ? { jobId, key: "" } : await uploadAndRegister("free");
      const response = await fetch("/api/master/claim-free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          jobId: uploaded.jobId,
          company: honeypot,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        alreadyClaimed?: boolean;
        jobId?: string;
        status?: string;
        downloadUrl?: string;
        rawUrl?: string;
        masterUrl?: string;
        message?: string;
      } | null;
      if (data?.jobId) setJobId(data.jobId);
      if (!response.ok || !data?.ok) {
        setError(data?.error || "Could not claim the free master.");
        return;
      }
      setNote(data.message || "Free master started.");
      setStatus({
        status: data.status,
        downloadUrl: data.downloadUrl,
        rawUrl: data.rawUrl,
        masterUrl: data.masterUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim the free master.");
    } finally {
      setPending(false);
    }
  }

  async function attachAddon() {
    setError("");
    setPending(true);
    try {
      const uploaded = await uploadAndRegister("addon");
      setNote(`Mix attached. Checkout will include Instant AI Master · ${money(price)}.`);
      onJobReady?.(uploaded.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach the mix.");
    } finally {
      setPending(false);
    }
  }

  const ready = status?.status === "ready" && status.masterUrl && status.rawUrl;

  return (
    <section className={cx(!compact && "mt-8")} aria-labelledby={compact ? undefined : "instant-ai-master-heading"}>
      {!compact ? (
        <div className="mb-4">
          <p className="micro-label">Instant AI Master</p>
          <h2 id="instant-ai-master-heading" className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white">
            {offer.title} ·{" "}
            {offer.price != null && price < offer.price ? (
              <span className="mr-2 text-lg font-medium text-muted line-through">{money(offer.price)}</span>
            ) : null}
            {money(price)}
          </h2>
          <AddonBadges addon={offer} />
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#94A3B8]">{offer.description}</p>
          <AddonMeta addon={offer} />
        </div>
      ) : null}

      <ObsidianNeumorphicCard className="p-5 sm:p-6">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cx(
            "rounded-[22px] border border-dashed px-4 py-8 text-center transition",
            dragOver ? "border-[#E11D2E]/70 bg-white/[0.04]" : "border-white/15 bg-black/20",
          )}
        >
          <p className="font-display text-lg font-semibold text-white">Drop a mix for Instant AI Master</p>
          <p className="mt-2 text-sm text-secondary">WAV, AIFF, FLAC, MP3, or M4A · up to 80 MB</p>
          <input
            ref={inputRef}
            type="file"
            accept=".wav,.aiff,.aif,.flac,.mp3,.m4a,.aac,.ogg,audio/*"
            className="sr-only"
            onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            className={cx(primaryButton, "mt-4")}
            onClick={() => inputRef.current?.click()}
          >
            {file ? "Replace file" : "Choose file"}
          </button>
          {file ? <p className="mt-3 text-sm text-gold">{file.name}</p> : null}
        </div>

        <form className="mt-4 space-y-3" onSubmit={compact ? (event) => event.preventDefault() : onPaid}>
          <label className="sr-only" htmlFor={compact ? "master-addon-email" : "master-email"}>
            Email
          </label>
          <input
            id={compact ? "master-addon-email" : "master-email"}
            type="email"
            autoComplete="email"
            placeholder="Email for the download link"
            value={email}
            onChange={(event) => setEmailEdit(event.target.value)}
            className={inputClass}
          />
          <input
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(event) => setHoneypot(event.target.value)}
            className="hidden"
            aria-hidden="true"
          />
          {error ? <Banner tone="error">{error}</Banner> : null}
          {note ? <Banner tone="ok">{note}</Banner> : null}
          {status?.status && status.status !== "ready" ? (
            <p className="text-sm text-secondary">Status: {status.status}{status.error ? ` — ${status.error}` : ""}</p>
          ) : null}

          {compact ? (
            <button type="button" className={cx(primaryButton, "w-full")} disabled={pending || !file} onClick={() => void attachAddon()}>
              {pending ? "Uploading…" : `Attach mix for ${money(price)} add-on`}
            </button>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="submit" className={cx(primaryButton, "flex-1")} disabled={pending || !file}>
                {pending ? "Working…" : `Pay ${money(price)} and master`}
              </button>
              <button
                type="button"
                className="inline-flex flex-1 items-center justify-center rounded-full border border-white/12 px-4 py-2.5 text-sm font-semibold text-white"
                disabled={pending || !file}
                onClick={() => void onFree()}
              >
                Use free newsletter perk
              </button>
            </div>
          )}
        </form>

        {!compact ? (
          <p className="mt-3 text-xs leading-5 text-muted">
            Newsletter signup unlocks exactly 1 free Instant AI Master per email. Already claimed?{" "}
            <Link href="/book" className="text-[#E11D2E] hover:underline">
              Book Me
            </Link>{" "}
            or pay {money(price)}.
          </p>
        ) : null}
      </ObsidianNeumorphicCard>

      {ready ? (
        <div className="mt-4 space-y-3">
          <InstantMasterAb rawUrl={status.rawUrl!} masterUrl={status.masterUrl!} />
          {status.downloadUrl ? (
            <a href={status.downloadUrl} className={cx(primaryButton, "w-full sm:w-auto")}>
              Download mastered file
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

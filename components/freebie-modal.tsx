"use client";

import { useEffect, useState, type FormEvent } from "react";
import { isEmail } from "@/lib/format";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { cx } from "@/lib/format";

export function FreebieModal({
  uploadId,
  title,
  onClose,
}: {
  uploadId: string;
  title: string;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (name.trim().length < 2) return setError("Add your name.");
    if (!isEmail(email)) return setError("Enter a valid email.");
    setPending(true);
    try {
      const response = await fetch("/api/freebie/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        downloadUrl?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.downloadUrl) {
        setError(data?.error ?? "Could not unlock download.");
        return;
      }
      setDownloadUrl(data.downloadUrl);
      setNote(data.message ?? "Download unlocked.");
    } catch {
      setError("Could not reach freebie unlock.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="freebie-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/12 bg-[#0D0D0D]/95 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#E11D2E] uppercase">Free download</p>
        <h2 id="freebie-title" className="mt-1 font-display text-xl font-semibold text-white">
          Unlock {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
          Drop your name and email to join the list and unlock the R2 download.
        </p>

        {downloadUrl ? (
          <div className="mt-4 space-y-3">
            {note ? <Banner tone="ok">{note}</Banner> : null}
            <a href={downloadUrl} className={cx(primaryButton, "inline-flex w-full justify-center")} download>
              Download now
            </a>
            <button type="button" className={cx(ghostButton, "w-full")} onClick={onClose}>
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-3">
            <Field label="Name" htmlFor="freebie-name">
              <input
                id="freebie-name"
                className={inputClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                autoFocus
              />
            </Field>
            <Field label="Email" htmlFor="freebie-email">
              <input
                id="freebie-email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </Field>
            {error ? <Banner tone="error">{error}</Banner> : null}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={cx(primaryButton, "flex-1")} disabled={pending}>
                {pending ? "Unlocking…" : "Subscribe & unlock"}
              </button>
              <button type="button" className={cx(ghostButton, "flex-1")} disabled={pending} onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

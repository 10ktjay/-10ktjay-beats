"use client";

import { useState, type FormEvent } from "react";
import { BOOKING_FILE_ACCEPT, BOOKING_FILE_MAX_BYTES, formatBookingBytes, isAllowedBookingFilename } from "@/lib/booking-files";
import { isEmail, isHttpUrl } from "@/lib/format";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

type BookingFilesFormProps = {
  bookingId: string;
  defaultEmail?: string;
  defaultProject?: string;
  podcast?: boolean;
  token?: string | null;
};

export function BookingFilesForm({ bookingId, defaultEmail = "", defaultProject = "", podcast = false, token }: BookingFilesFormProps) {
  const [returnEmail, setReturnEmail] = useState(defaultEmail);
  const [projectTitle, setProjectTitle] = useState(defaultProject);
  const [file, setFile] = useState<File | null>(null);
  const [externalLink, setExternalLink] = useState("");
  const [notes, setNotes] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!isEmail(returnEmail)) return setError("Add a valid client return email.");
    if (projectTitle.trim().length < 2) return setError("Add a project / track name.");
    if (referenceUrl.trim() && !isHttpUrl(referenceUrl)) {
      return setError("Reference links need to start with http:// or https://.");
    }
    if (externalLink.trim() && !isHttpUrl(externalLink)) {
      return setError("The file link needs to start with http:// or https://.");
    }
    if (!file && !externalLink.trim()) {
      return setError("Upload a ZIP, stems, WAV, or video file, or paste a Google Drive, Dropbox, or WeTransfer link.");
    }
    if (file && !isAllowedBookingFilename(file.name)) {
      return setError("Use ZIP/RAR/7Z, stems or WAV, or video (.mp4 .mov .webm).");
    }
    if (file && file.size > BOOKING_FILE_MAX_BYTES) {
      return setError("That file is over 2 GB. Paste a Drive, Dropbox, or WeTransfer link instead.");
    }

    setPending(true);
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      let stemKey: string | undefined;
      let stemName: string | undefined;
      let stemSize: number | undefined;
      if (file) {
        setProgress(`Uploading ${file.name} (${formatBookingBytes(file.size)})…`);
        const uploaded = await uploadFileDirectToR2(file, "bookings", {
          skipMultipart: true,
          onProgress: (item) => setProgress(`Uploading ${item.percent}%`),
        });
        stemKey = uploaded.key;
        stemName = file.name;
        stemSize = file.size;
      }

      const response = await fetch("/api/bookings/files", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { "x-order-token": token } : {}) },
        body: JSON.stringify({
          bookingId,
          returnEmail: returnEmail.trim(),
          projectTitle: projectTitle.trim(),
          notes: notes.trim(),
          referenceUrl: referenceUrl.trim(),
          externalLink: externalLink.trim(),
          stemKey,
          stemName,
          stemSize,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(formatHttpError(response, data, "The studio did not accept those files."));
        return;
      }
      setSuccess(data.message ?? "Files received.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send those files. Try again in a moment.");
    } finally {
      setPending(false);
      setProgress("");
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 shadow-[0_0_40px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-5"
    >
      <h2 className="font-display text-lg font-semibold text-white">Send project files</h2>
      <p className="mt-1 text-sm text-secondary">
        {podcast
          ? "Checkout is confirmed. Upload a ZIP, audio, or footage, or paste a Drive, Dropbox, or WeTransfer link."
          : "Checkout is confirmed. Upload ZIP / stems / WAV / video, or paste a Drive, Dropbox, or WeTransfer link."}
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Client Return Email" htmlFor="files-return-email">
          <input
            id="files-return-email"
            type="email"
            value={returnEmail}
            onChange={(event) => setReturnEmail(event.target.value)}
            autoComplete="email"
            required
            className={inputClass}
          />
        </Field>
        <Field label={podcast ? "Podcast / Episode Name" : "Project / Track Name"} htmlFor="files-project-name">
          <input
            id="files-project-name"
            value={projectTitle}
            onChange={(event) => setProjectTitle(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field
          label="File upload"
          htmlFor="files-upload"
          hint="Goes straight to storage. Large files are not sent through email."
        >
          <input
            id="files-upload"
            type="file"
            accept={BOOKING_FILE_ACCEPT}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
          />
        </Field>
        <Field label="Optional external link" htmlFor="files-external-link" hint="Google Drive, Dropbox, or WeTransfer.">
          <input
            id="files-external-link"
            value={externalLink}
            onChange={(event) => setExternalLink(event.target.value)}
            placeholder="https://drive.google.com/..."
            className={inputClass}
          />
        </Field>
        <Field label={podcast ? "Episode Notes" : "Notes / Reference Track"} htmlFor="files-notes">
          <textarea
            id="files-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            className={inputClass}
            placeholder={podcast ? "Audio notes, edit notes, or anything the studio should know." : "Mix notes, edit notes, or anything the studio should know."}
          />
        </Field>
        <Field label="Reference link" htmlFor="files-reference" hint="Optional YouTube, Spotify, Drive, or similar.">
          <input
            id="files-reference"
            value={referenceUrl}
            onChange={(event) => setReferenceUrl(event.target.value)}
            placeholder="https://"
            className={inputClass}
          />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
          {pending ? progress || "Sending files…" : "Submit files"}
        </button>
      </div>
      {error ? (
        <div className="mt-3">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
      {success ? (
        <div className="mt-3">
          <Banner tone="ok">{success}</Banner>
        </div>
      ) : null}
    </form>
  );
}

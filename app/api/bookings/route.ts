import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import {
  packageById,
  packageDueTodayCents,
  packageQuotedPriceCents,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import { uploadToR2 } from "@/lib/r2";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox, sendEmail } from "@/lib/resend";
import { insertActivity, insertBooking } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_FILE = 30 * 1024 * 1024;

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const form = await request.formData();
  const name = text(form, "name");
  const dob = text(form, "dob");
  const email = text(form, "email").toLowerCase();
  const projectTitle = text(form, "projectTitle");
  const packageId = text(form, "packageId");
  const date = text(form, "date");
  const rush = text(form, "rush") === "true";
  const referenceUrl = text(form, "referenceUrl");
  const mixNotes = text(form, "mixNotes") || text(form, "notes");
  const editingNotes = text(form, "editingNotes");
  const stemLink = text(form, "stemLink");
  const footageLink = text(form, "footageLink");
  const payment = text(form, "payment");
  const rightsCleared = text(form, "rightsCleared") === "true";
  const upload = form.get("stems");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  let pack = packageById(packageId);
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { loadPackages } = await import("@/lib/owner-cms-server");
    const { toMixPackage } = await import("@/lib/site-cms");
    const admin = createAdminClient();
    if (admin) {
      const rows = await loadPackages(admin, true);
      const match = rows.find((row) => row.id === packageId);
      if (match) pack = toMixPackage(match);
    }
  } catch {
    /* keep static package */
  }
  const inbox = getBookingInbox();

  if (name.length < 2) return error("Add the client's full legal name.");
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return error("DOB must be a valid date.");
  if (!isEmail(email)) return error("Add a valid email.");
  if (projectTitle.length < 2) return error("Add a project title.");
  if (!pack) return error("Pick a package.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Pick a valid date.");
  if (payment !== "deposit" && payment !== "full") return error("Choose a deposit or pay-in-full.");
  if (!rightsCleared) {
    return error("Confirm you have cleared rights for the stems, track, and/or footage you are submitting.");
  }
  if (referenceUrl && !isHttpUrl(referenceUrl)) {
    return error("Reference song/video links need to start with http:// or https://.");
  }

  const isMix = pack.category === "mix";
  if (isMix) {
    if (!file && !stemLink) return error("Upload stems or paste a Google Drive, Dropbox, or WeTransfer link.");
    if (stemLink && !isHttpUrl(stemLink)) return error("The stem link needs to start with http:// or https://.");
    if (file && file.size > MAX_FILE) {
      return error("File is over 30 MB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
    }
  } else {
    if (!footageLink) {
      return error("Add a footage link (Google Drive, Dropbox, YouTube, IG, TikTok, etc.).");
    }
    if (!isHttpUrl(footageLink)) return error("Footage links need to start with http:// or https://.");
    if (file) return error("Video bookings are remote-only — send a footage link instead of uploading a shoot file.");
  }

  const quotedPriceCents = packageQuotedPriceCents(pack, rush);
  const dueTodayCents = packageDueTodayCents(quotedPriceCents, payment as "deposit" | "full");
  const total = quotedPriceCents / 100;
  const dueToday = dueTodayCents / 100;
  const paymentLabel = payment === "full" ? "Paid in Full" : "50% Deposit";

  let r2Key: string | null = null;
  let r2Url: string | null = null;
  let r2Stubbed = false;
  if (file) {
    const uploaded = await uploadToR2(file, "bookings");
    if (!uploaded.ok) {
      return error(`Could not store stems upload: ${uploaded.error}`, 502);
    }
    r2Key = uploaded.key;
    r2Url = uploaded.url;
    r2Stubbed = uploaded.stubbed;
  }

  const mediaLink = isMix ? stemLink : footageLink;
  const stemsStored = r2Url || (r2Key ? `r2://${r2Key}` : "") || mediaLink;
  const assetLabel = file?.name || mediaLink || stemsStored || projectTitle;

  let persisted = false;
  const supabase = await createClientOrNull();
  let userId: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  const attestation = buildAttestation({
    emailOrUserId: userId ?? email,
    filenameOrUrl: assetLabel,
    consentGranted: rightsCleared,
  });

  if (supabase) {
    try {
      await insertBooking(supabase, {
        userId,
        clientName: name,
        email,
        projectTitle,
        packageId: pack.id,
        packageName: pack.name,
        rush,
        payment: payment as "deposit" | "full",
        quotedPriceCents,
        dueTodayCents,
        mixNotes: isMix ? mixNotes : "",
        editingNotes: isMix ? "" : editingNotes || mixNotes,
        stemLink: stemsStored,
        referenceUrl,
        attestation,
      });
      persisted = true;
      if (userId) {
        await insertActivity(supabase, userId, {
          kind: "booking",
          title: "Booking submitted",
          detail: `${projectTitle} · ${pack.name} · ${paymentLabel}`,
        }).catch(() => undefined);
      }
    } catch (err) {
      console.info("Booking Supabase insert skipped:", err instanceof Error ? err.message : err);
    }
  }

  const categoryLabel =
    pack.category === "mix" ? "Mixing & Mastering" : pack.category === "video" ? "Video / Clips" : "Bundle";
  const studioMail = await sendOwnerCopy({
    replyTo: email,
    subject: `New booking · ${projectTitle}`,
    text: formatOwnerBlock([
      `New ${categoryLabel} request`,
      "",
      `Client full legal name: ${name}`,
      `Client DOB: ${dob || "— (not provided)"}`,
      `Email: ${email}`,
      `Project: ${projectTitle}`,
      `Package: ${pack.name}`,
      `Package ID: ${pack.id}`,
      `Category: ${pack.category}`,
      `Turnaround: ${packageTurnaroundLabel(pack)}`,
      `Desired date: ${date}`,
      `Rush: ${rush ? "Yes" : "No"}`,
      `Payment: ${paymentLabel}`,
      `Quoted price cents: ${quotedPriceCents}`,
      `Due today cents: ${dueTodayCents}`,
      `Total: $${total.toFixed(2)}`,
      `Due today: $${dueToday.toFixed(2)}`,
      `Reference song/video: ${referenceUrl || "—"}`,
      `Stems / footage link: ${mediaLink || "—"}`,
      `Upload: ${file?.name ?? "none"}`,
      `R2 key: ${r2Key || "—"}`,
      `R2 url: ${r2Url || (r2Stubbed ? "(stubbed — no public URL)" : "—")}`,
      `Mixing notes: ${isMix ? mixNotes || "—" : "—"}`,
      `Editing notes: ${isMix ? "—" : editingNotes || mixNotes || "—"}`,
      `Rights / consent attestation: ${rightsCleared ? "granted" : "missing"}`,
      `Attestation hash: ${attestation.attestation_hash}`,
      `Attested at: ${attestation.attested_at}`,
      `Saved to Supabase: ${persisted ? "yes" : "no"}`,
      `Owner inbox mirror: ${inbox}`,
    ]),
  });

  const clientMail = email
    ? await sendEmail({
        to: email,
        subject: `We got your booking · ${projectTitle}`,
        text: [
          `Thanks ${name},`,
          ``,
          `10K UNDERGROUNDMIX received your ${pack.name} request for ${projectTitle}.`,
          `Due today (stubbed checkout): $${dueToday.toFixed(2)}.`,
          `Desired return date: ${date}${rush ? " (rush)" : ""}.`,
          ``,
          `The studio inbox (${inbox}) has a copy of your notes and media links.`,
          `Reply if you need to update files. Video services are remote-only (no on-location shoots).`,
        ].join("\n"),
      })
    : null;

  const mailFailed =
    (!studioMail.ok && !studioMail.stubbed) || (clientMail && !clientMail.ok && !clientMail.stubbed);
  const stubbed = studioMail.ok && studioMail.stubbed;
  const mailed = studioMail.ok && !studioMail.stubbed;

  const r2Note = file
    ? r2Stubbed
      ? " Stem upload stubbed (R2 env incomplete)."
      : r2Key
        ? ` Stem upload stored in R2 (${r2Key}).`
        : ""
    : "";

  return Response.json({
    ok: true,
    notify: inbox,
    total,
    dueToday,
    quotedPriceCents,
    dueTodayCents,
    packageId: pack.id,
    persisted,
    emailed: mailed,
    stubbed,
    r2Key,
    attestationHash: attestation.attestation_hash,
    attestedAt: attestation.attested_at,
    notesReceived: mixNotes.length > 0 || editingNotes.length > 0,
    message: mailed
      ? `Booking received for ${projectTitle}. Confirmation emailed to ${email}; studio notice sent to ${inbox}. Due today: $${dueToday.toFixed(2)}.${r2Note}`
      : mailFailed
        ? `Booking received, but email failed. Due today: $${dueToday.toFixed(2)}.${r2Note}`
        : `Booking received for ${projectTitle}. Due today: $${dueToday.toFixed(2)}.${stubbed ? " (email stubbed — Resend key missing)" : ""}${r2Note}`,
  });
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

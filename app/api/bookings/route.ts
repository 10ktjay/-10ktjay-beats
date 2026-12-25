import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  packageById,
  packageDueTodayCents,
  packageNeedsStems,
  packageQuotedPriceCents,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import { publicUrlForKey } from "@/lib/r2";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox, sendEmail } from "@/lib/resend";
import { notifyUploadCopy } from "@/lib/upload-copy-email";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { getStripe, isStripeConfigured, truncateStripeMeta } from "@/lib/stripe";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { insertActivity, insertBooking } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_FILE = 30 * 1024 * 1024;

/**
 * JSON after optional direct R2 stem upload:
 * { name, dob, email, projectTitle, packageId, date, rush, extraRevision,
 *   referenceUrl, mixNotes, editingNotes, stemLink, footageLink, payment,
 *   rightsCleared, stemKey?, stemUrl?, stemName?, stemSize? }
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "bookings", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return error(banned.error, banned.status);

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    dob?: string;
    email?: string;
    projectTitle?: string;
    packageId?: string;
    date?: string;
    rush?: boolean | string;
    extraRevision?: boolean | string;
    referenceUrl?: string;
    mixNotes?: string;
    editingNotes?: string;
    notes?: string;
    stemLink?: string;
    footageLink?: string;
    payment?: string;
    rightsCleared?: boolean | string;
    stemKey?: string;
    stemUrl?: string;
    stemName?: string;
    stemSize?: number;
  } | null;

  if (!body) return error("Invalid JSON body.");

  const name = String(body.name ?? "").trim();
  const dob = String(body.dob ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const projectTitle = String(body.projectTitle ?? "").trim();
  const packageId = String(body.packageId ?? "").trim();
  const date = String(body.date ?? "").trim();
  const rush = body.rush === true || body.rush === "true";
  const extraRevision = body.extraRevision === true || body.extraRevision === "true";
  const referenceUrl = String(body.referenceUrl ?? "").trim();
  const mixNotes = String(body.mixNotes ?? body.notes ?? "").trim();
  const editingNotes = String(body.editingNotes ?? "").trim();
  const stemLink = String(body.stemLink ?? "").trim();
  const footageLink = String(body.footageLink ?? "").trim();
  const payment = String(body.payment ?? "").trim();
  const rightsCleared = body.rightsCleared === true || body.rightsCleared === "true";
  const stemKey = String(body.stemKey ?? "").trim();
  const stemName = String(body.stemName ?? "").trim();
  const stemSize = typeof body.stemSize === "number" ? body.stemSize : 0;
  const hasStemUpload = Boolean(stemKey);

  let pack = packageById(packageId);
  let siteSettings: import("@/lib/site-cms").SiteSettings | null = null;
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { loadPackages, loadSettings } = await import("@/lib/owner-cms-server");
    const { toMixPackage } = await import("@/lib/site-cms");
    const admin = createAdminClient();
    if (admin) {
      const [rows, settings] = await Promise.all([loadPackages(admin, true), loadSettings(admin)]);
      siteSettings = settings;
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
  const needsStems = packageNeedsStems(pack);
  if (isMix && needsStems) {
    if (!hasStemUpload && !stemLink) return error("Upload stems or paste a Google Drive, Dropbox, or WeTransfer link.");
    if (stemLink && !isHttpUrl(stemLink)) return error("The stem link needs to start with http:// or https://.");
    if (hasStemUpload && stemSize > MAX_FILE) {
      return error("File is over 30 MB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
    }
    if (hasStemUpload && stemKey && !stemKey.startsWith("bookings/")) {
      return error("stemKey must be under bookings/.");
    }
  } else if (!isMix) {
    if (!footageLink) {
      return error("Add a footage link (Google Drive, Dropbox, YouTube, IG, TikTok, etc.).");
    }
    if (!isHttpUrl(footageLink)) return error("Footage links need to start with http:// or https://.");
    if (hasStemUpload) return error("Video bookings are remote-only — send a footage link instead of uploading a shoot file.");
  }

  let packForQuote = pack;
  if (pack && siteSettings) {
    const { resolvePackagePrice } = await import("@/lib/pricing");
    const priced = resolvePackagePrice(pack, siteSettings);
    packForQuote = { ...pack, price: priced.amount };
  }
  const quotedPriceCents = packageQuotedPriceCents(packForQuote!, rush, { extraRevision });
  const dueTodayCents = packageDueTodayCents(quotedPriceCents, payment as "deposit" | "full");
  const total = quotedPriceCents / 100;
  const dueToday = dueTodayCents / 100;
  const paymentLabel = payment === "full" ? "Paid in Full" : "50% Deposit";

  let r2Key: string | null = stemKey || null;
  let r2Url: string | null = null;
  if (stemKey) {
    r2Url = String(body.stemUrl ?? "").trim() || publicUrlForKey(stemKey) || `r2://${stemKey}`;
    if (!r2Url) {
      return error("[save] Stem upload key/URL missing.", 503);
    }
  }

  const mediaLink = isMix ? stemLink : footageLink;
  const stemsStored = r2Url || (r2Key ? `r2://${r2Key}` : "") || mediaLink;
  const assetLabel = stemName || mediaLink || stemsStored || projectTitle;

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

  const needsPayment = dueTodayCents >= 50;
  let bookingId: string | null = null;
  const writer = createServiceRoleClient() ?? supabase;
  if (writer) {
    try {
      const row = await insertBooking(writer, {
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
        status: needsPayment ? "Pending payment" : "Awaiting Stems",
      });
      bookingId = row?.id ? String(row.id) : null;
      persisted = true;
      await sendOwnerAlert({
        kind: "booking",
        subject: `New booking · ${projectTitle}`,
        text: `${name} requested ${pack.name} for ${projectTitle}. Due today $${dueToday.toFixed(2)}. Status: ${needsPayment ? "pending payment" : "awaiting stems"}.`,
      });
      if (userId) {
        await insertActivity(writer, userId, {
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
      `Extra revision: ${extraRevision ? "Yes" : "No"}`,
      `Payment: ${paymentLabel}`,
      `Quoted price cents: ${quotedPriceCents}`,
      `Due today cents: ${dueTodayCents}`,
      `Total: $${total.toFixed(2)}`,
      `Due today: $${dueToday.toFixed(2)}`,
      `Reference song/video: ${referenceUrl || "—"}`,
      `Stems / footage link: ${mediaLink || "—"}`,
      `Upload: ${stemName || (stemKey ? "uploaded" : "none")}`,
      `R2 key: ${r2Key || "—"}`,
      `R2 url: ${r2Url || "—"}`,
      `Mixing notes: ${isMix ? mixNotes || "—" : "—"}`,
      `Editing notes: ${isMix ? "—" : editingNotes || mixNotes || "—"}`,
      `Rights / consent attestation: ${rightsCleared ? "granted" : "missing"}`,
      `Attestation hash: ${attestation.attestation_hash}`,
      `Attested at: ${attestation.attested_at}`,
      `Saved to Supabase: ${persisted ? "yes" : "no"}`,
      `Owner inbox mirror: ${inbox}`,
    ]),
  });

  if (stemKey) {
    await notifyUploadCopy({
      kind: "Book Me",
      subject: `Booking stems · ${projectTitle}`,
      replyTo: email,
      files: [
        {
          key: stemKey,
          name: stemName || null,
          size: stemSize || null,
        },
      ],
      lines: [
        `Client: ${name}`,
        `Email: ${email}`,
        `Project: ${projectTitle}`,
        `Package: ${pack.name}`,
        `Date: ${date}`,
        `Payment: ${paymentLabel}`,
        `Stem link: ${stemLink || "—"}`,
        `Reference: ${referenceUrl || "—"}`,
        `Booking ID: ${bookingId || "—"}`,
      ],
    });
  }

  const clientMail = email
    ? await sendEmail({
        to: email,
        subject: `We got your booking · ${projectTitle}`,
        text: [
          `Thanks ${name},`,
          ``,
          `10K UNDERGROUNDMIX received your ${pack.name} request for ${projectTitle}.`,
          needsPayment
            ? `Due today: $${dueToday.toFixed(2)}. Complete the Stripe checkout to confirm the booking.`
            : `Nothing is due today.`,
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

  const r2Note = stemKey
    ? r2Key
      ? ` Stem upload stored in R2 (${r2Key}).`
      : ""
    : "";

  let checkoutUrl: string | null = null;
  if (needsPayment) {
    if (!bookingId) {
      return error("Could not save the booking, so checkout did not start.", 503);
    }
    if (!isStripeConfigured()) {
      return error("Card checkout is not configured yet. The request was saved as pending payment.", 503);
    }
    const stripe = getStripe();
    if (!stripe) return error("Stripe is not available.", 503);
    const siteUrl = getConfiguredSiteUrl();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: dueTodayCents,
            product_data: {
              name: truncateStripeMeta(`${pack.name} · ${paymentLabel}`, 120),
              description: truncateStripeMeta(projectTitle, 200),
            },
          },
        },
      ],
      success_url: `${siteUrl}/book?checkout=success`,
      cancel_url: `${siteUrl}/book?checkout=cancel`,
      customer_email: email,
      client_reference_id: userId || bookingId,
      metadata: {
        kind: "booking",
        bookingId,
        dueTodayCents: String(dueTodayCents),
        userId: userId || "",
        email: truncateStripeMeta(email, 120),
      },
    });
    checkoutUrl = session.url;
    if (!checkoutUrl) return error("Stripe did not return a checkout URL.", 502);
  }

  return Response.json({
    ok: true,
    url: checkoutUrl,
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

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

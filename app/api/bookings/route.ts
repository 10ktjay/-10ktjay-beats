import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import {
  bookingNotifyFromPackage,
  sendBookingOwnerEmail,
} from "@/lib/booking-emails";
import { BOOKING_FILE_MAX_BYTES, isAllowedBookingFilename, packageNeedsClientFiles } from "@/lib/booking-files";
import { resolveBookingDownloadUrl } from "@/lib/booking-download";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import {
  albumExtraTrackCount,
  albumExtraTracksFeeDollars,
  clampAlbumMixedStemsTracks,
  mixedStemsFeeDollars,
  packageAllowsQueueSkipAddon,
  packageAllowsRushTurnaround,
  packageById,
  packageOffersMixedStems,
  packageQuotedPriceCents,
  QUEUE_SKIP_FEE,
} from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import {
  DEFAULT_PODCAST_CATALOG,
  isPodcastPackageId,
  podcastAllowsQueueSkip,
  podcastAllowsRush,
  podcastCompareAtCents,
  podcastGroup,
  podcastRevisionsLabel,
  podcastSavingsCents,
  podcastToMixPackage,
  podcastTurnaroundLabel,
  quotePodcastBooking,
  type PodcastCatalog,
  type PodcastTier,
} from "@/lib/podcast";
import { insertPodcastBookingDetail, loadPodcastCatalog, loadQueueSkipFee } from "@/lib/podcast-server";
import { headR2Object, isR2Configured, isStudioDeliveryKey, publicUrlForKey } from "@/lib/r2";
import { podcastInvoiceNotes } from "@/lib/invoice-email";
import { loadPackages, loadSettings } from "@/lib/owner-cms-server";
import { resolvePackagePrice } from "@/lib/pricing";
import { toMixPackage, type SiteSettings } from "@/lib/site-cms";
import { releaseStudioPromoUse, reserveStudioPromoUse } from "@/lib/studio-promo";
import type { ServiceAgreement } from "@/lib/studio/agreement";
import { formatSession, STUDIO_TZ, zonedDate } from "@/lib/studio/calendar";
import { albumExtraTrackPrice, bookingTotals, isMeetingPlatform, revisionsCount, serviceRevisions, serviceTurnaround, validSignature } from "@/lib/studio/config";
import { confirmationPath, confirmStudioOrder } from "@/lib/studio/fulfillment";
import { updateOrder } from "@/lib/studio/orders";
import { lookupBookingPromo } from "@/lib/studio/promo";
import { findOpenSlot, loadAvailability, releaseSlot, reserveSlot } from "@/lib/studio/server-calendar";
import { agreementHash, applyPackageOverrides, extraRevisionFee, livePodcastCatalog, loadActiveAgreement, loadOverrides, loadStudioConfig, logError } from "@/lib/studio/server-config";
import type { LineItem, StudioOrderRow } from "@/lib/studio/types";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { getStripe, isStripeConfigured, mapStripeError, truncateStripeMeta } from "@/lib/stripe";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { insertActivity, insertBooking } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

/**
 * JSON after optional direct R2 file upload:
 * { name, dob, email, returnEmail, projectTitle, packageId, date, rush, queueSkip, extraRevision,
 *   referenceUrl, mixNotes, editingNotes, stemLink, footageLink, payment,
 *   rightsCleared, mixedStems?, albumTracks?, stemKey?, stemUrl?, stemName?, stemSize? }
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
    returnEmail?: string;
    projectTitle?: string;
    packageId?: string;
    date?: string;
    rush?: boolean | string;
    queueSkip?: boolean | string;
    extraRevision?: boolean | string;
    mixedStems?: boolean | string;
    albumTracks?: number | string;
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
    expectedTotalCents?: number;
    promoCode?: string;
    sessionStart?: string;
    meetingNeeded?: boolean;
    meetingPlatform?: string;
    meetingNote?: string;
    agreementAccepted?: boolean;
    agreementVersion?: string;
    signature?: string;
  } | null;

  if (!body) return error("Invalid JSON body.");

  const name = String(body.name ?? "").trim();
  const dob = String(body.dob ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const returnEmail = String(body.returnEmail ?? body.email ?? "").trim().toLowerCase();
  const projectTitle = String(body.projectTitle ?? "").trim();
  const packageId = String(body.packageId ?? "").trim();
  let date = String(body.date ?? "").trim();
  const rushRequested = body.rush === true || body.rush === "true";
  const queueSkipRequested = body.queueSkip === true || body.queueSkip === "true";
  const extraRevisionRequested = body.extraRevision === true || body.extraRevision === "true";
  const sessionStart = String(body.sessionStart ?? "").trim();
  const meetingNeeded = body.meetingNeeded === true;
  const meetingPlatform = meetingNeeded && isMeetingPlatform(body.meetingPlatform) ? body.meetingPlatform : null;
  const meetingNote = String(body.meetingNote ?? "").trim().slice(0, 1000);
  const promoCode = String(body.promoCode ?? "").trim().slice(0, 60);
  const signature = validSignature(body.signature);
  const mixedStemsRequested = body.mixedStems === true || body.mixedStems === "true";
  const albumTracks = clampAlbumMixedStemsTracks(body.albumTracks);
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

  const admin = createServiceRoleClient();
  const [config, overrides] = await Promise.all([loadStudioConfig(admin), loadOverrides(admin)]);
  const extraFee = extraRevisionFee(config);
  const extraRevision = extraRevisionRequested && extraFee != null;

  let pack = packageById(packageId);
  let queueSkipPack = packageById("queue-skip");
  let siteSettings: SiteSettings | null = null;
  if (admin) {
    try {
      const [rows, settings] = await Promise.all([loadPackages(admin, false), loadSettings(admin)]);
      siteSettings = settings;
      const match = rows.find((row) => row.id === packageId);
      if (match) pack = match.is_active ? toMixPackage(match) : null;
      const queueSkipRow = rows.find((row) => row.id === "queue-skip");
      if (queueSkipRow) queueSkipPack = toMixPackage(queueSkipRow);
    } catch {
      /* keep static package */
    }
  }
  if (pack) pack = applyPackageOverrides(pack, overrides, config);

  let podcast: { catalog: PodcastCatalog; tier: PodcastTier; queueSkipFee: number } | null = null;
  if (isPodcastPackageId(packageId)) {
    let catalog: PodcastCatalog = DEFAULT_PODCAST_CATALOG;
    let fee = QUEUE_SKIP_FEE;
    if (admin) {
      try {
        [catalog, fee] = await Promise.all([loadPodcastCatalog(admin), loadQueueSkipFee(admin)]);
      } catch (err) {
        console.error("[bookings:podcast]", err instanceof Error ? err.message : err);
        return error("Podcast pricing is unavailable right now. Try again in a moment.", 503);
      }
    }
    catalog = livePodcastCatalog(catalog, overrides, config);
    const tier = catalog.tiers.find((item) => item.id === packageId && item.active);
    pack = tier ? podcastToMixPackage(tier) : null;
    if (tier) podcast = { catalog, tier, queueSkipFee: fee };
  }

  if (name.length < 2) return error("Add the client's full legal name.");
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return error("DOB must be a valid date.");
  if (!isEmail(email)) return error("Add a valid email.");
  if (!isEmail(returnEmail)) return error("Add a valid client return email.");
  if (projectTitle.length < 2) return error("Add a project title.");
  if (!pack) return error("Pick a package.");
  if (sessionStart && Number.isFinite(Date.parse(sessionStart))) date = zonedDate(Date.parse(sessionStart));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Pick a valid date.");
  if (payment !== "deposit" && payment !== "full") return error("Choose a deposit or pay-in-full.");
  if (!rightsCleared) {
    return error("Confirm you have cleared rights for the stems, track, and/or footage you are submitting.");
  }
  if (body.agreementAccepted !== true) return error("Read and agree to the 10K Underground Studio Service Agreement.");
  if (!signature) return error("Type your full legal name (first and last) as your e-signature.");
  if (meetingNeeded && !meetingPlatform) return error("Choose a call platform.");
  if (name.length > 200 || projectTitle.length > 300 || returnEmail.length > 254) return error("Name, email, or project title is too long.");
  if (referenceUrl && !isHttpUrl(referenceUrl)) {
    return error("Reference song/video links need to start with http:// or https://.");
  }

  let podcastQuote: ReturnType<typeof quotePodcastBooking> | null = null;
  if (podcast) {
    if (mixedStemsRequested) return error("Mixed stems are not offered on podcast packages.");
    if (rushRequested && !podcastAllowsRush(podcast.tier, podcast.catalog.settings)) {
      return error("Rush Turnaround is not available on this package.", 409);
    }
    if (queueSkipRequested && !podcastAllowsQueueSkip(podcast.tier, podcast.catalog.settings)) {
      return error("Queue Skip is not available on this package.", 409);
    }
    podcastQuote = quotePodcastBooking({
      tier: podcast.tier,
      settings: podcast.catalog.settings,
      queueSkipFee: podcast.queueSkipFee,
      rush: rushRequested,
      queueSkip: queueSkipRequested,
      extraRevision,
      extraRevisionFee: extraFee,
      payment,
    });
  }

  const rush = podcastQuote
    ? podcastQuote.rush
    : rushRequested && config.addons.rush.visible && packageAllowsRushTurnaround(pack.id);
  const queueSkip = podcastQuote
    ? podcastQuote.queueSkip
    : queueSkipRequested && config.addons["queue-skip"].visible && packageAllowsQueueSkipAddon(pack.id);
  const isMix = pack.category === "mix";
  const needsFiles = packageNeedsClientFiles(pack);
  const mediaLink = isMix ? stemLink : footageLink || stemLink;
  if (hasStemUpload && (!stemKey.startsWith("bookings/") || stemKey.includes(".."))) {
    return error("stemKey must be under bookings/.");
  }
  if (needsFiles) {
    if (!hasStemUpload && !mediaLink) {
      return error("Upload a ZIP, stems, WAV, or video file, or paste a Google Drive, Dropbox, or WeTransfer link.");
    }
    if (mediaLink && !isHttpUrl(mediaLink)) return error("The file link needs to start with http:// or https://.");
    if (hasStemUpload && stemSize > BOOKING_FILE_MAX_BYTES) {
      return error("File is over 2 GB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
    }
    if (hasStemUpload && stemName && !isAllowedBookingFilename(stemName)) {
      return error("Book Me files must be ZIP/RAR/7Z, stems or WAV, or video (.mp4 .mov .webm).");
    }
    if (hasStemUpload && isR2Configured()) {
      const head = await headR2Object(stemKey);
      if (!head) return error("The uploaded file was not found in storage. Upload it again.");
      if (head.contentLength != null && head.contentLength > BOOKING_FILE_MAX_BYTES) {
        return error("File is over 2 GB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
      }
    }
  }

  let packForQuote = pack;
  if (pack && siteSettings && !podcast) {
    const priced = resolvePackagePrice(pack, siteSettings);
    packForQuote = { ...pack, price: priced.amount };
  }
  if (packForQuote && !packageAllowsRushTurnaround(packForQuote.id)) {
    packForQuote = { ...packForQuote, rush: 0 };
  }
  const mixedStems = mixedStemsRequested && packageOffersMixedStems(pack.id);
  const stemsFee = mixedStemsFeeDollars(pack.id, mixedStems, albumTracks);
  const extraAlbumTrackFee = albumExtraTrackPrice(config);
  const extraAlbumTrackCount = albumExtraTrackCount(pack.id, albumTracks);
  const extraAlbumTracksFee = albumExtraTracksFeeDollars(pack.id, albumTracks, extraAlbumTrackFee);
  let queueSkipFee = 0;
  if (podcastQuote) {
    queueSkipFee = podcastQuote.queueSkipCents / 100;
  } else if (queueSkip) {
    queueSkipFee = queueSkipPack?.price ?? QUEUE_SKIP_FEE;
    if (queueSkipPack && siteSettings) {
      queueSkipFee = resolvePackagePrice(queueSkipPack, siteSettings).amount;
    }
  }
  const subtotalCents = podcastQuote?.totalCents ?? packageQuotedPriceCents(packForQuote!, rush, {
    extraRevision,
    extraRevisionFee: extraFee ?? 0,
    mixedStems,
    albumTracks,
    extraAlbumTrackFee,
    queueSkipFee,
  });
  const bookingPackageName = [
    pack.name,
    extraAlbumTrackCount > 0 ? `+${extraAlbumTrackCount} extra ${extraAlbumTrackCount === 1 ? "track" : "tracks"}` : "",
    mixedStems ? "Mixed stems" : "",
    queueSkip ? "Queue Skip" : "",
  ]
    .filter(Boolean)
    .join(" + ");

  const cents = (dollars: number) => Math.round(dollars * 100);
  const baseCents = podcastQuote?.baseCents ?? cents(packForQuote.price);
  const extraAlbumTracksCents = cents(extraAlbumTracksFee);
  const rushCents = podcastQuote?.rushCents ?? (rush ? cents(packForQuote.rush) : 0);
  const extraCents = podcastQuote?.extraRevisionCents ?? (extraRevision ? cents(extraFee ?? 0) : 0);
  const skipCents = podcastQuote?.queueSkipCents ?? cents(queueSkipFee);
  const stemsCents = cents(stemsFee);

  const promo = promoCode ? await lookupBookingPromo(promoCode, config) : null;
  if (promoCode && !promo) return error("That promo code is invalid, expired, or not valid for studio bookings.", 409);
  const totals = bookingTotals({ subtotalCents, baseCents, promo: promo?.promo ?? null, payment });
  if (promo && totals.discountCents <= 0) return error("That promo code gives no discount on this package. Remove it to continue.", 409);
  const quotedPriceCents = totals.totalCents;
  const dueTodayCents = totals.dueCents;
  if (body.expectedTotalCents != null && body.expectedTotalCents !== quotedPriceCents) {
    return error("Pricing for this package just changed. Review the updated total and submit again.", 409);
  }

  if (!admin) return error("Could not save the booking, so checkout did not start.", 503);
  const needsPayment = !totals.waived;
  if (needsPayment && !isStripeConfigured()) return error("Card checkout is not configured yet.", 503);

  let agreement: ServiceAgreement;
  try {
    agreement = await loadActiveAgreement(admin);
  } catch (err) {
    logError("agreement", err);
    return error("The service agreement is unavailable right now. Try again in a moment.", 503);
  }
  if (String(body.agreementVersion ?? "") !== agreement.version) {
    return error("The service agreement was updated. Review and sign the updated agreement.", 409, "agreement");
  }

  // Calendar problems never block a booking; only a slot someone else took does.
  let slot: { start: string; end: string; bufferMinutes: number } | null = null;
  let scheduleFallback = false;
  if (sessionStart || meetingNeeded) {
    const availability = await loadAvailability(admin);
    if (availability.available) {
      if (!sessionStart) return error("Pick a date and time for your call.");
      const open = findOpenSlot(availability.days, sessionStart);
      if (!open) return error("That time is no longer available. Pick another time.", 409, "slot");
      slot = { start: open.start, end: open.end, bufferMinutes: availability.settings.bufferMinutes };
    } else {
      scheduleFallback = true;
    }
  }

  const podcastSavings = podcast ? podcastSavingsCents(podcast.tier, podcast.catalog.tiers) : 0;
  const podcastCompareAt =
    podcast && podcast.tier.savingsMode === "auto" && podcastSavings > 0
      ? podcastCompareAtCents(podcast.tier, podcast.catalog.tiers)
      : null;
  const total = quotedPriceCents / 100;
  const dueToday = dueTodayCents / 100;
  const paymentLabel = payment === "full" ? "Paid in Full" : "50% Deposit";

  const r2Key: string | null = stemKey || null;
  let r2Url: string | null = null;
  if (stemKey) {
    const given = String(body.stemUrl ?? "").trim();
    r2Url = podcast
      ? `r2://${stemKey}`
      : (given && !isStudioDeliveryKey(given) ? given : "") || publicUrlForKey(stemKey) || `r2://${stemKey}`;
    if (!r2Url) {
      return error("[save] File upload key/URL missing.", 503);
    }
  }

  const stemsStored = r2Url || (r2Key ? `r2://${r2Key}` : "") || mediaLink;
  const assetLabel = stemName || mediaLink || stemsStored || projectTitle;
  const filesSubmitted = Boolean(stemKey || mediaLink);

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
    emailOrUserId: userId ?? returnEmail,
    filenameOrUrl: assetLabel,
    consentGranted: rightsCleared,
  });

  let bookingId: string | null = null;
  let order: StudioOrderRow | null = null;
  let reservedPromoId = "";
  const writer = admin;
  {
    try {
      const row = await insertBooking(writer, {
        userId,
        clientName: name,
        email: returnEmail,
        projectTitle,
        packageId: pack.id,
        packageName: bookingPackageName,
        rush,
        payment: payment as "deposit" | "full",
        quotedPriceCents,
        dueTodayCents,
        mixNotes: isMix ? mixNotes : "",
        editingNotes: isMix ? "" : editingNotes || mixNotes,
        stemLink: stemsStored,
        referenceUrl,
        attestation,
        status: needsPayment ? "Pending payment" : filesSubmitted ? "Files received" : "Awaiting Stems",
      });
      bookingId = row?.id ? String(row.id) : null;
      persisted = true;
      if (podcast && podcastQuote && bookingId) {
        await insertPodcastBookingDetail(writer, {
          booking_id: bookingId,
          tier_id: podcast.tier.id,
          tier_group: podcast.tier.group,
          turnaround_label: podcastTurnaroundLabel(podcast.tier),
          revisions: podcast.tier.revisions,
          desired_date: date,
          base_cents: podcastQuote.baseCents,
          rush_cents: podcastQuote.rushCents,
          queue_skip_cents: podcastQuote.queueSkipCents,
          extra_revision_cents: podcastQuote.extraRevisionCents,
          savings_cents: podcastSavings,
          extra_link: stemKey && mediaLink ? mediaLink : null,
        });
      }
      if (!bookingId) throw new Error("Booking id missing.");

      const lineItems: LineItem[] = [
        { label: pack.name, amountCents: baseCents },
        {
          label: `${config.addons["album-extra-track"].title} (${extraAlbumTrackCount} × $${extraAlbumTrackFee.toFixed(2)})`,
          amountCents: extraAlbumTracksCents,
        },
        { label: config.addons.rush.title, amountCents: rushCents },
        { label: config.addons["extra-revision"].title, amountCents: extraCents },
        { label: "Mixed stems", amountCents: stemsCents },
        { label: config.addons["queue-skip"].title, amountCents: skipCents },
      ].filter((line, index) => index === 0 || line.amountCents > 0);
      const revisionsLabel = podcast
        ? podcast.tier.revisionsLabel || podcastRevisionsLabel(podcast.tier.revisions)
        : serviceRevisions(pack);
      const included = podcast && !podcast.tier.revisionsLabel ? podcast.tier.revisions : revisionsCount(revisionsLabel);
      const invoiceNotes = [
        ...(podcast
          ? podcastInvoiceNotes({
              podcastTier: podcastGroup(podcast.tier.group).shortLabel,
              ...(podcastCompareAt
                ? { podcastSavingsCents: String(podcastSavings), podcastCompareAtCents: String(podcastCompareAt) }
                : {}),
            })
          : []),
        filesSubmitted
          ? "The studio has your files and will follow up at this email."
          : "Send your files from your booking page if you have not already.",
        scheduleFallback ? "Online scheduling was unavailable. The studio will confirm a time with you." : "",
      ].filter(Boolean);
      const draft: Partial<StudioOrderRow> = {
        order_id: bookingId,
        user_id: userId,
        client_name: name,
        client_email: returnEmail,
        project_title: projectTitle,
        package_id: pack.id,
        package_name: bookingPackageName,
        category: podcast ? "podcast" : pack.category,
        payment_option: payment,
        payment_status: "pending",
        line_items: lineItems,
        subtotal_cents: subtotalCents,
        discount_cents: totals.discountCents,
        promo_code: promo?.promo.code ?? null,
        total_cents: quotedPriceCents,
        deposit_cents: dueTodayCents,
        turnaround_label: podcast ? podcastTurnaroundLabel(podcast.tier) : serviceTurnaround(pack),
        revisions_label: revisionsLabel || null,
        revisions_included: included + (extraRevision ? 1 : 0),
        extra_revision_cents: cents(extraFee ?? 0),
        invoice_notes: invoiceNotes,
        desired_date: date,
        session_start: slot?.start ?? null,
        session_end: slot?.end ?? null,
        timezone: STUDIO_TZ,
        schedule_conflict: scheduleFallback && Boolean(sessionStart),
        meeting_needed: meetingNeeded,
        meeting_platform: meetingPlatform,
        meeting_url: meetingPlatform ? config.defaultMeetingLinks[meetingPlatform] ?? null : null,
        meeting_note: meetingNote || null,
      };
      const inserted = await admin.from("studio_orders").insert(draft).select("*").single();
      if (inserted.error) throw new Error(inserted.error.message);
      order = inserted.data as StudioOrderRow;

      if (slot) {
        const reserved = await reserveSlot(admin, { orderId: bookingId, ...slot, status: "held" });
        if (reserved === "conflict") {
          await admin.from("bookings").delete().eq("id", bookingId);
          return error("That time was just taken. Pick another time.", 409, "slot");
        }
        if (reserved === "error") {
          slot = null;
          order =
            (await updateOrder(admin, bookingId, {
              session_start: null,
              session_end: null,
              schedule_conflict: true,
              invoice_notes: [...invoiceNotes, "Online scheduling was unavailable. The studio will confirm a time with you."],
            })) ?? order;
        }
      }

      const accepted = await admin.from("agreement_acceptances").insert({
        order_id: bookingId,
        agreement_version: agreement.version,
        accepted_by_name: signature,
        accepted_by_email: returnEmail,
        ip_address: clientIp(request),
        user_agent: (request.headers.get("user-agent") || "").slice(0, 500),
        agreement_snapshot_hash: agreementHash(agreement),
      });
      if (accepted.error) {
        await releaseSlot(admin, bookingId);
        throw new Error(accepted.error.message);
      }

      if (promo) {
        if (!(await reserveStudioPromoUse(promo.row.id))) {
          await releaseSlot(admin, bookingId);
          await updateOrder(admin, bookingId, { payment_status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: "Promo code unavailable" });
          return error("That promo code has reached its usage limit.", 409);
        }
        reservedPromoId = promo.row.id;
      }

      await sendOwnerAlert({
        kind: "booking",
        to: config.ownerNotifyEmail || undefined,
        subject: `New booking · ${projectTitle}`,
        text: `${name} requested ${bookingPackageName} for ${projectTitle}. Due today $${dueToday.toFixed(2)}. Status: ${needsPayment ? "pending payment" : "awaiting stems"}.`,
      });
      if (userId) {
        await insertActivity(writer, userId, {
          kind: "booking",
          title: "Booking submitted",
          detail: `${projectTitle} · ${bookingPackageName} · ${paymentLabel}`,
        }).catch(() => undefined);
      }
    } catch (err) {
      logError("booking-insert", err);
      if (!reservedPromoId || !order) return error("Could not save the booking, so checkout did not start.", 503);
    }
  }
  if (!order || !bookingId) return error("Could not save the booking, so checkout did not start.", 503);
  const dueDate = slot
    ? `${formatSession(slot.start)}${meetingPlatform ? ` · ${meetingPlatform} call` : ""}`
    : meetingPlatform
      ? `${date} · ${meetingPlatform} call requested`
      : date;

  const notes = isMix ? mixNotes : editingNotes || mixNotes;
  const download = await resolveBookingDownloadUrl({
    stemKey: r2Key,
    stemsUrl: stemsStored,
    externalLink: mediaLink,
  });

  let filesOwnerMail: Awaited<ReturnType<typeof sendBookingOwnerEmail>> | null = null;
  if (filesSubmitted) {
    filesOwnerMail = await sendBookingOwnerEmail(
      bookingNotifyFromPackage({ ...pack, name: bookingPackageName }, {
        kind: "files",
        projectName: projectTitle,
        returnEmail,
        clientName: name,
        amountCents: dueTodayCents,
        dueTodayCents,
        quotedPriceCents,
        payment,
        downloadUrl: download.url,
        downloadLabel: download.label,
        externalLink: mediaLink,
        dueDate,
        notes,
        referenceUrl,
        bookingId,
        rush,
      }),
    );
  }

  let paidOwnerMail: Awaited<ReturnType<typeof sendBookingOwnerEmail>> | null = null;
  if (!needsPayment) {
    paidOwnerMail = await sendBookingOwnerEmail(
      bookingNotifyFromPackage({ ...pack, name: bookingPackageName }, {
        kind: "paid",
        projectName: projectTitle,
        returnEmail,
        clientName: name,
        amountCents: dueTodayCents,
        dueTodayCents,
        quotedPriceCents,
        payment,
        downloadUrl: download.url,
        downloadLabel: download.label,
        externalLink: mediaLink,
        dueDate,
        notes,
        referenceUrl,
        bookingId,
        rush,
      }),
    );
  }

  const studioMail = filesOwnerMail ?? paidOwnerMail;
  const mailFailed = studioMail && !studioMail.ok && !studioMail.stubbed;
  const stubbed = Boolean(studioMail?.ok && studioMail.stubbed);
  const mailed = Boolean(studioMail?.ok && !studioMail.stubbed);

  const r2Note = stemKey
    ? r2Key
      ? ` File upload stored in R2 (${r2Key}).`
      : ""
    : "";

  let checkoutUrl: string | null = null;
  let orderUrl: string | null = null;
  if (!needsPayment) {
    await confirmStudioOrder(admin, bookingId, { paidCents: 0, sessionId: null, receiptUrl: null });
    orderUrl = await confirmationPath(admin, order);
  } else {
    const stripe = getStripe();
    if (!stripe) return error("Stripe is not available.", 503);
    const siteUrl = getConfiguredSiteUrl();
    const returnQuery = podcast ? "tab=podcast&" : "";
    const podcastDescription = podcastQuote
      ? [
          projectTitle.slice(0, 80),
          podcastQuote.rushCents ? `Rush Turnaround +$${(podcastQuote.rushCents / 100).toFixed(2)}` : "",
          podcastQuote.queueSkipCents ? `Queue Skip +$${(podcastQuote.queueSkipCents / 100).toFixed(2)}` : "",
          podcastQuote.extraRevisionCents ? `Extra revision +$${(podcastQuote.extraRevisionCents / 100).toFixed(2)}` : "",
          podcastCompareAt ? `Bundle saves $${(podcastSavings / 100).toFixed(2)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
    const promoDescription = promo && totals.discountCents > 0 ? `${promo.promo.code} −$${(totals.discountCents / 100).toFixed(2)}` : "";
    const description = [
      podcastDescription || (mixedStems ? `${projectTitle} · mixed stems +$${stemsFee.toFixed(2)}` : projectTitle),
      promoDescription,
    ]
      .filter(Boolean)
      .join(" · ");
    const abandon = async () => {
      await releaseSlot(admin, bookingId, true);
      if (reservedPromoId) await releaseStudioPromoUse(reservedPromoId).catch(() => undefined);
    };
    let session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: dueTodayCents,
              product_data: {
                name: truncateStripeMeta(`${bookingPackageName} · ${paymentLabel}`, 120),
                description: truncateStripeMeta(description, 200),
              },
            },
          },
        ],
        success_url: `${siteUrl}${await confirmationPath(admin, order)}`,
        // Stripe requires at least 30 minutes. The slot hold outlasts the session.
        ...(slot ? { expires_at: Math.floor(Date.now() / 1000) + 31 * 60 } : {}),
        cancel_url: `${siteUrl}/book?${returnQuery}checkout=cancel&booking=${encodeURIComponent(bookingId)}`,
        customer_email: returnEmail,
        client_reference_id: userId || bookingId,
        metadata: {
          kind: "booking",
          studioOrder: "1",
          bookingId,
          subtotalCents: String(subtotalCents),
          discountCents: String(totals.discountCents),
          ...(promo ? { promoCode: promo.promo.code, studioPromoId: promo.row.id, studioPromoReserved: "1" } : {}),
          dueTodayCents: String(dueTodayCents),
          quotedPriceCents: String(quotedPriceCents),
          payment,
          packageName: truncateStripeMeta(bookingPackageName, 120),
          mixedStems: mixedStems ? "true" : "false",
          mixedStemsFeeCents: String(Math.round(stemsFee * 100)),
          rush: rush ? "true" : "false",
          rushFeeCents: String(rush ? Math.round((packForQuote?.rush ?? 0) * 100) : 0),
          extraRevision: extraRevision ? "true" : "false",
          extraRevisionFeeCents: String(extraCents),
          packageBaseCents: String(Math.round((packForQuote?.price ?? 0) * 100)),
          extraAlbumTracks: String(extraAlbumTrackCount),
          extraAlbumTracksFeeCents: String(extraAlbumTracksCents),
          queueSkip: queueSkip ? "true" : "false",
          queueSkipFeeCents: String(Math.round(queueSkipFee * 100)),
          projectTitle: truncateStripeMeta(projectTitle, 200),
          returnEmail: truncateStripeMeta(returnEmail, 120),
          desiredDate: truncateStripeMeta(dueDate, 80),
          userId: userId || "",
          email: truncateStripeMeta(returnEmail, 120),
          ...(podcast
            ? {
                podcastTier: podcastGroup(podcast.tier.group).shortLabel,
                podcastTurnaround: truncateStripeMeta(podcastTurnaroundLabel(podcast.tier), 100),
                podcastRevisions: podcastRevisionsLabel(podcast.tier.revisions),
                ...(podcastCompareAt
                  ? { podcastSavingsCents: String(podcastSavings), podcastCompareAtCents: String(podcastCompareAt) }
                  : {}),
              }
            : {}),
        },
      });
    } catch (err) {
      await abandon();
      const mapped = mapStripeError(err, "booking-checkout");
      return error(mapped.error, mapped.status);
    }
    checkoutUrl = session.url;
    if (!checkoutUrl) {
      await abandon();
      return error("Stripe did not return a checkout URL.", 502);
    }
    await updateOrder(admin, bookingId, { checkout_session_id: session.id }).catch((err) => logError("session", err));
  }

  return Response.json({
    ok: true,
    url: checkoutUrl,
    orderUrl,
    bookingId,
    total,
    dueToday,
    quotedPriceCents,
    dueTodayCents,
    packageId: pack.id,
    mixedStems,
    mixedStemsFee: stemsFee,
    persisted,
    emailed: mailed,
    stubbed,
    r2Key,
    attestationHash: attestation.attestation_hash,
    attestedAt: attestation.attested_at,
    notesReceived: mixNotes.length > 0 || editingNotes.length > 0,
    message: mailed
      ? `Booking received for ${projectTitle}. Confirmation emailed to ${returnEmail}. Due today: $${dueToday.toFixed(2)}.${r2Note}`
      : mailFailed
        ? `Booking received, but email failed. Due today: $${dueToday.toFixed(2)}.${r2Note}`
        : `Booking received for ${projectTitle}. Due today: $${dueToday.toFixed(2)}.${stubbed ? " (email stubbed — Resend key missing)" : ""}${r2Note}`,
  });
}

function error(message: string, status = 400, code?: string) {
  return Response.json({ ok: false, error: message, ...(code ? { code } : {}) }, { status });
}

import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import {
  bookingNotifyFromPackage,
  buildBookingFilesReceivedEmail,
  sendBookingOwnerEmail,
} from "@/lib/booking-emails";
import { BOOKING_FILE_MAX_BYTES, isAllowedBookingFilename, packageNeedsClientFiles } from "@/lib/booking-files";
import { resolveBookingDownloadUrl } from "@/lib/booking-download";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  clampAlbumMixedStemsTracks,
  EXTRA_REVISION_FEE,
  mixedStemsFeeDollars,
  packageAllowsQueueSkipAddon,
  packageAllowsRushTurnaround,
  packageById,
  packageDueTodayCents,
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
import { headR2Object, isR2Configured, publicUrlForKey } from "@/lib/r2";
import { sendEmail } from "@/lib/resend";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { getStripe, isStripeConfigured, truncateStripeMeta } from "@/lib/stripe";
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
  } | null;

  if (!body) return error("Invalid JSON body.");

  const name = String(body.name ?? "").trim();
  const dob = String(body.dob ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const returnEmail = String(body.returnEmail ?? body.email ?? "").trim().toLowerCase();
  const projectTitle = String(body.projectTitle ?? "").trim();
  const packageId = String(body.packageId ?? "").trim();
  const date = String(body.date ?? "").trim();
  const rushRequested = body.rush === true || body.rush === "true";
  const queueSkipRequested = body.queueSkip === true || body.queueSkip === "true";
  const extraRevision = body.extraRevision === true || body.extraRevision === "true";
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

  let pack = packageById(packageId);
  let queueSkipPack = packageById("queue-skip");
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
      const queueSkipRow = rows.find((row) => row.id === "queue-skip");
      if (queueSkipRow) queueSkipPack = toMixPackage(queueSkipRow);
    }
  } catch {
    /* keep static package */
  }

  let podcast: { catalog: PodcastCatalog; tier: PodcastTier; queueSkipFee: number } | null = null;
  if (isPodcastPackageId(packageId)) {
    const admin = createServiceRoleClient();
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Pick a valid date.");
  if (payment !== "deposit" && payment !== "full") return error("Choose a deposit or pay-in-full.");
  if (!rightsCleared) {
    return error("Confirm you have cleared rights for the stems, track, and/or footage you are submitting.");
  }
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
      payment,
    });
    if (body.expectedTotalCents != null && body.expectedTotalCents !== podcastQuote.totalCents) {
      return error("Pricing for this package just changed. Review the updated total and submit again.", 409);
    }
  }

  const rush = podcastQuote ? podcastQuote.rush : rushRequested && packageAllowsRushTurnaround(pack.id);
  const queueSkip = podcastQuote
    ? podcastQuote.queueSkip
    : queueSkipRequested && packageAllowsQueueSkipAddon(pack.id);
  const isMix = pack.category === "mix";
  const needsFiles = packageNeedsClientFiles(pack);
  const mediaLink = isMix ? stemLink : footageLink || stemLink;
  if (needsFiles) {
    if (!hasStemUpload && !mediaLink) {
      return error("Upload a ZIP, stems, WAV, or video file, or paste a Google Drive, Dropbox, or WeTransfer link.");
    }
    if (mediaLink && !isHttpUrl(mediaLink)) return error("The file link needs to start with http:// or https://.");
    if (hasStemUpload && stemSize > BOOKING_FILE_MAX_BYTES) {
      return error("File is over 2 GB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
    }
    if (hasStemUpload && stemKey && !stemKey.startsWith("bookings/")) {
      return error("stemKey must be under bookings/.");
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
    const { resolvePackagePrice } = await import("@/lib/pricing");
    const priced = resolvePackagePrice(pack, siteSettings);
    packForQuote = { ...pack, price: priced.amount };
  }
  if (packForQuote && !packageAllowsRushTurnaround(packForQuote.id)) {
    packForQuote = { ...packForQuote, rush: 0 };
  }
  const mixedStems = mixedStemsRequested && packageOffersMixedStems(pack.id);
  const stemsFee = mixedStemsFeeDollars(pack.id, mixedStems, albumTracks);
  let queueSkipFee = 0;
  if (podcastQuote) {
    queueSkipFee = podcastQuote.queueSkipCents / 100;
  } else if (queueSkip) {
    queueSkipFee = queueSkipPack?.price ?? QUEUE_SKIP_FEE;
    if (queueSkipPack && siteSettings) {
      const { resolvePackagePrice } = await import("@/lib/pricing");
      queueSkipFee = resolvePackagePrice(queueSkipPack, siteSettings).amount;
    }
  }
  const quotedPriceCents = podcastQuote?.totalCents ?? packageQuotedPriceCents(packForQuote!, rush, {
    extraRevision,
    mixedStems,
    albumTracks,
    queueSkipFee,
  });
  const bookingPackageName = [pack.name, mixedStems ? "Mixed stems" : "", queueSkip ? "Queue Skip" : ""]
    .filter(Boolean)
    .join(" + ");
  const dueTodayCents =
    podcastQuote?.dueTodayCents ?? packageDueTodayCents(quotedPriceCents, payment as "deposit" | "full");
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
    r2Url = podcast
      ? `r2://${stemKey}`
      : String(body.stemUrl ?? "").trim() || publicUrlForKey(stemKey) || `r2://${stemKey}`;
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

  const needsPayment = dueTodayCents >= 50;
  let bookingId: string | null = null;
  const writer = createServiceRoleClient() ?? supabase;
  if (writer) {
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
      await sendOwnerAlert({
        kind: "booking",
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
      console.info("Booking Supabase insert skipped:", err instanceof Error ? err.message : err);
    }
  }

  const notes = isMix ? mixNotes : editingNotes || mixNotes;
  const download = await resolveBookingDownloadUrl({
    stemKey: r2Key,
    stemsUrl: stemsStored,
    externalLink: mediaLink,
  });

  let filesOwnerMail: Awaited<ReturnType<typeof sendBookingOwnerEmail>> | null = null;
  let filesClientMail: Awaited<ReturnType<typeof sendEmail>> | null = null;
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
        dueDate: date,
        notes,
        referenceUrl,
        bookingId,
        rush,
      }),
    );
    const filesClient = buildBookingFilesReceivedEmail({
      clientName: name,
      projectName: projectTitle,
      packageName: bookingPackageName,
    });
    filesClientMail = await sendEmail({
      to: returnEmail,
      subject: filesClient.subject,
      text: filesClient.text,
      html: filesClient.html,
    });
  }

  let paidOwnerMail: Awaited<ReturnType<typeof sendBookingOwnerEmail>> | null = null;
  if (!needsPayment) {
    paidOwnerMail = await sendBookingOwnerEmail(
      bookingNotifyFromPackage({ ...pack, name: bookingPackageName }, {
        kind: payment === "full" ? "paid" : "deposit",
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
        dueDate: date,
        notes,
        referenceUrl,
        bookingId,
        rush,
      }),
    );
  }

  const clientMail = returnEmail
    ? await sendEmail({
        to: returnEmail,
        subject: `We got your booking · ${projectTitle}`,
        text: [
          `Thanks ${name},`,
          ``,
          `10K UNDERGROUNDMIX received your ${bookingPackageName} request for ${projectTitle}.`,
          needsPayment
            ? `Due today: $${dueToday.toFixed(2)}. Complete the Stripe checkout to confirm the booking.`
            : `Nothing is due today.`,
          `Desired return date: ${date}${rush ? " (rush)" : ""}.`,
          ``,
          `The studio has a copy of your notes and media links.`,
          `Reply if you need to update files.`,
        ].join("\n"),
        replyTo: undefined,
      })
    : null;

  const studioMail = filesOwnerMail ?? paidOwnerMail;
  const mailFailed =
    (studioMail && !studioMail.ok && !studioMail.stubbed) ||
    (clientMail && !clientMail.ok && !clientMail.stubbed) ||
    (filesClientMail && !filesClientMail.ok && !filesClientMail.stubbed);
  const stubbed = Boolean(studioMail?.ok && studioMail.stubbed);
  const mailed = Boolean(studioMail?.ok && !studioMail.stubbed);

  const r2Note = stemKey
    ? r2Key
      ? ` File upload stored in R2 (${r2Key}).`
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
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: dueTodayCents,
            product_data: {
              name: truncateStripeMeta(`${bookingPackageName} · ${paymentLabel}`, 120),
              description: truncateStripeMeta(
                podcastDescription ||
                (mixedStems
                  ? `${projectTitle} · mixed stems +$${stemsFee.toFixed(2)}`
                  : projectTitle),
                200,
              ),
            },
          },
        },
      ],
      success_url: `${siteUrl}/book?${returnQuery}checkout=success&booking=${encodeURIComponent(bookingId)}`,
      cancel_url: `${siteUrl}/book?${returnQuery}checkout=cancel&booking=${encodeURIComponent(bookingId)}`,
      customer_email: returnEmail,
      client_reference_id: userId || bookingId,
      metadata: {
        kind: "booking",
        bookingId,
        dueTodayCents: String(dueTodayCents),
        quotedPriceCents: String(quotedPriceCents),
        payment,
        packageName: truncateStripeMeta(bookingPackageName, 120),
        mixedStems: mixedStems ? "true" : "false",
        mixedStemsFeeCents: String(Math.round(stemsFee * 100)),
        rush: rush ? "true" : "false",
        rushFeeCents: String(rush ? Math.round((packForQuote?.rush ?? 0) * 100) : 0),
        extraRevision: extraRevision ? "true" : "false",
        extraRevisionFeeCents: String(extraRevision ? Math.round(EXTRA_REVISION_FEE * 100) : 0),
        packageBaseCents: String(Math.round((packForQuote?.price ?? 0) * 100)),
        queueSkip: queueSkip ? "true" : "false",
        queueSkipFeeCents: String(Math.round(queueSkipFee * 100)),
        projectTitle: truncateStripeMeta(projectTitle, 200),
        returnEmail: truncateStripeMeta(returnEmail, 120),
        desiredDate: truncateStripeMeta(date, 40),
        userId: userId || "",
        email: truncateStripeMeta(returnEmail, 120),
        ...(podcast
          ? {
              podcastTier: podcastGroup(podcast.tier.group).shortLabel,
              podcastTurnaround: podcastTurnaroundLabel(podcast.tier),
              podcastRevisions: podcastRevisionsLabel(podcast.tier.revisions),
              ...(podcastCompareAt
                ? { podcastSavingsCents: String(podcastSavings), podcastCompareAtCents: String(podcastCompareAt) }
                : {}),
            }
          : {}),
      },
    });
    checkoutUrl = session.url;
    if (!checkoutUrl) return error("Stripe did not return a checkout URL.", 502);
  }

  return Response.json({
    ok: true,
    url: checkoutUrl,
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

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

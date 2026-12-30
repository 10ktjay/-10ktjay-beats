"use client";

import {
  Suspense,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ALBUM_INCLUDED_TRACKS,
  ALL_BOOK_PACKAGES,
  BUNDLE_PACKAGES,
  CLIP_PACKAGES,
  MIX_BUNDLE_PACKAGES,
  MIX_MASTER_CARD_IDS,
  MIXED_STEMS_FEE_PER_TRACK,
  PACKAGES,
  QUEUE_SKIP_FEE,
  RUSH_TURNAROUND_COPY,
  albumExtraTrackCount,
  albumExtraTracksFeeDollars,
  packageQuotedPriceCents,
  SERVICE_BOOKING_COPY,
  VIDEO_PACKAGES,
  clipPackSaveVsSingles,
  isMixMasterBundleId,
  mixMasterTurnaroundLabel,
  mixedStemsFeeDollars,
  packageAllowsQueueSkipAddon,
  packageAllowsRushTurnaround,
  packageById,
  packageOffersMixedStems,
  packageRushLines,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import {
  BOOKING_FILE_ACCEPT,
  BOOKING_FILE_MAX_BYTES,
  formatBookingBytes,
  isAllowedBookingFilename,
  packageNeedsClientFiles,
} from "@/lib/booking-files";
import { cx, isEmail, isHttpUrl, money, moneyClassName } from "@/lib/format";
import {
  isPodcastPackageId,
  PODCAST_GROUPS,
  podcastAllowsQueueSkip,
  podcastAllowsRush,
  podcastBookingName,
  podcastRevisionsLabel,
  podcastToMixPackage,
  podcastTurnaroundLabel,
  quotePodcastBooking,
  toCents,
  type PublicPodcastCatalog,
} from "@/lib/podcast";
import { resolvePackagePrice } from "@/lib/pricing";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import type { MixPackage } from "@/lib/types";
import { ABPlayer } from "@/components/ab-player";
import { useAuth } from "@/components/auth-provider";
import { BookingFilesForm } from "@/components/booking-files-form";
import { InstantAiMasterGate } from "@/components/instant-ai-master-gate";
import { MixMasterCards } from "@/components/mix-master-cards";
import { PodcastAddons, PodcastCards, PodcastChecklist } from "@/components/podcast-editing";
import { SalePrice } from "@/components/sale-price";
import { VideoPreviewShowcase } from "@/components/video-preview-showcase";
import { TipJarButton } from "@/components/tip-jar";
import { Banner, Field, inputClass, primaryButton, PopularBadge } from "@/components/ui";
import { AgreementSigner, BookingPromoField, EMPTY_SCHEDULE, SchedulePicker, type CalendarStatus, type Schedule } from "@/components/studio/booking-fields";
import { PodcastSamples } from "@/components/studio/podcast-samples";
import { HeroPromoCallout } from "@/components/studio/promo-callouts";
import { AddonBadges, AddonMeta, CardDepositTerms, PolicyNote, PromoBadge, SaveBadge } from "@/components/studio/shared";
import { FALLBACK_STUDIO_CONFIG , useHydrated } from "@/components/studio/use-studio-config";
import type { AppliedPromo } from "@/lib/promo";
import { DEFAULT_AGREEMENT, type ServiceAgreement } from "@/lib/studio/agreement";
import { zonedDate } from "@/lib/studio/calendar";
import {
  addonPrice,
  albumExtraTrackPrice,
  bookingTotals,
  DEFAULT_MIX_CHECKLIST,
  extraRevisionPrice,
  RUSH_DISPLAY_DEFAULT,
  saveBadgeAmount,
  validSignature,
  type ChecklistItem,
  type StudioPolicy,
  type StudioPublicConfig,
} from "@/lib/studio/config";

type TabId = "mix" | "video" | "ai-master" | "podcast";
type Payment = "deposit" | "full";

const BOOK_TABS: { id: TabId; label: string }[] = [
  { id: "video", label: "Video & clips" },
  { id: "mix", label: "Mixing & mastering" },
  { id: "ai-master", label: "Instant AI Master" },
  { id: "podcast", label: "Podcast Editing" },
];

async function fetchPodcastCatalog(): Promise<PublicPodcastCatalog | null> {
  try {
    const response = await fetch("/api/podcast", { cache: "no-store" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; podcast?: PublicPodcastCatalog } | null;
    return response.ok && data?.ok && data.podcast ? data.podcast : null;
  } catch {
    return null;
  }
}

async function fetchBookingConfig() {
  try {
    const response = await fetch("/api/studio/config?agreement=1", { cache: "no-store" });
    const data = (await response.json()) as { ok?: boolean; config?: StudioPublicConfig; agreement?: ServiceAgreement };
    return data.ok && data.config ? { config: data.config, agreement: data.agreement ?? DEFAULT_AGREEMENT } : null;
  } catch {
    return null;
  }
}

const policyItems = (policy: StudioPolicy): ChecklistItem[] => [
  { label: "Deposit", text: policy.deposit },
  { label: "Balance & delivery", text: policy.balance },
];

function parseTab(value: string | null, masterJob?: string | null, packageId?: string | null): TabId {
  if (value === "ai-master" || value === "aimaster" || value === "instant-ai-master") return "ai-master";
  if (value === "mix" || value === "mixing" || value === "mastering") return "mix";
  if (value === "video" || value === "clips" || value === "bundles") return "video";
  if (value === "podcast" || value === "podcasts" || value === "podcast-editing") return "podcast";
  // Instant AI Master checkout and email previews return with masterJob.
  if (masterJob) return "ai-master";
  if (packageId === "full-review" || packageId === "queue-skip") return "mix";
  if (isPodcastPackageId(packageId)) return "podcast";
  return "video";
}

export function BookStudio() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading booking…</div>}>
      <BookStudioInner />
    </Suspense>
  );
}

function BookStudioInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const packageQuery = searchParams.get("package");
  const tab = parseTab(searchParams.get("tab"), searchParams.get("masterJob"), packageQuery);
  const checkoutState = searchParams.get("checkout");
  const checkoutBookingId = searchParams.get("booking") ?? "";

  const [livePackages, setLivePackages] = useState<MixPackage[]>(ALL_BOOK_PACKAGES);
  const [popularIds, setPopularIds] = useState<string[]>(["clip-6", "clip-20", "remote-drop"]);
  const [consentCopy, setConsentCopy] = useState("");
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [packageId, setPackageId] = useState<string>(
    packageQuery && packageQuery !== "queue-skip" && packageById(packageQuery)
      ? packageQuery
      : tab === "video"
        ? VIDEO_PACKAGES[0].id
        : PACKAGES[0].id,
  );
  const [podcast, setPodcast] = useState<PublicPodcastCatalog | null>(null);
  const [podcastFailed, setPodcastFailed] = useState(false);
  const [podcastId, setPodcastId] = useState(isPodcastPackageId(packageQuery) ? (packageQuery ?? "") : "");
  const [podcastNotes, setPodcastNotes] = useState("");
  const [podcastLink, setPodcastLink] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [rush, setRush] = useState(false);
  const [queueSkip, setQueueSkip] = useState(packageQuery === "queue-skip");
  const [extraRevision, setExtraRevision] = useState(false);
  const [mixedStems, setMixedStems] = useState(false);
  const [albumTracks, setAlbumTracks] = useState(10);
  const [reference, setReference] = useState("");
  const [mixNotes, setMixNotes] = useState("");
  const [editingNotes, setEditingNotes] = useState("");
  const [stemLink, setStemLink] = useState("");
  const [footageLink, setFootageLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [payment, setPayment] = useState<Payment>("deposit");
  const [rightsCleared, setRightsCleared] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [studio, setStudio] = useState<StudioPublicConfig>(FALLBACK_STUDIO_CONFIG);
  const [agreement, setAgreement] = useState<ServiceAgreement>(DEFAULT_AGREEMENT);
  const [agreed, setAgreed] = useState(false);
  const [signature, setSignature] = useState("");
  const [schedule, setSchedule] = useState<Schedule>(EMPTY_SCHEDULE);
  const [calendar, setCalendar] = useState<CalendarStatus>("loading");
  const [calendarKey, setCalendarKey] = useState(0);
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [liveQueueSkip, setLiveQueueSkip] = useState<MixPackage | null>(null);
  const [contentKey, setContentKey] = useState(0);
  // Deterministic SSR/prerender clock; Date.now() only after mount (Next cacheComponents).
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    startTransition(() => {
      setNowMs(Date.now());
    });
  }, []);

  const hydrated = useHydrated();
  const signedInEmail = (hydrated && user?.email) || "";
  const emailValue = email || signedInEmail;

  const mixPackages = useMemo(
    () => livePackages.filter((pkg) => pkg.category === "mix"),
    [livePackages],
  );
  const videoPackages = useMemo(
    () => livePackages.filter((pkg) => pkg.category === "video"),
    [livePackages],
  );
  const bundlePackages = useMemo(
    () => livePackages.filter((pkg) => pkg.category === "bundle"),
    [livePackages],
  );
  const clipPackages = useMemo(
    () => videoPackages.filter((pkg) => pkg.id.startsWith("clip-")),
    [videoPackages],
  );

  useEffect(() => {
    let active = true;
    void fetchBookingConfig().then((next) => {
      if (!active || !next) return;
      setStudio(next.config);
      setAgreement(next.agreement);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!signedInEmail) return;
    let active = true;
    fetch("/api/studio/me", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { me?: { name: string; email: string; platform: string } | null }) => {
        const me = data?.me;
        if (!active || !me) return;
        if (me.name) setName((current) => current || me.name);
        if (me.email) setEmail((current) => current || me.email);
        if (me.platform) setSchedule((current) => (current.platform ? current : { ...current, platform: me.platform }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [signedInEmail]);

  useEffect(() => {
    let active = true;
    fetch("/api/site/content")
      .then((response) => response.json())
      .then((data: {
        ok?: boolean;
        packages?: MixPackage[];
        popularIds?: string[];
        settings?: SiteSettings;
        queueSkipPackage?: MixPackage | null;
      }) => {
        if (!active || !data?.ok) return;
        if (data.queueSkipPackage !== undefined) {
          setLiveLoaded(true);
          setLiveQueueSkip(data.queueSkipPackage);
          setPopularIds(data.popularIds ?? []);
        }
        if (data.packages?.length) {
          setLivePackages(
            data.packages.map((pkg) => ({
              ...pkg,
              rush: pkg.id === "queue-skip" ? 0 : pkg.rush,
              summary: pkg.summary.replaceAll("90 days", "30 days"),
              includes: pkg.includes.map((line) => line.replaceAll("90 days", "30 days")),
            })),
          );
        }
        if (data.popularIds?.length) setPopularIds(data.popularIds);
        if (data.settings) {
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
          if (data.settings.terms_consent_copy) setConsentCopy(data.settings.terms_consent_copy);
        }
      })
      .catch(() => {
        /* keep static catalog */
      });
    return () => {
      active = false;
    };
  }, [contentKey]);

  useEffect(() => {
    let active = true;
    void fetchPodcastCatalog().then((next) => {
      if (!active) return;
      setPodcast(next);
      setPodcastFailed(!next);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab === "ai-master" || tab === "podcast") return;
    const nextDefault =
      tab === "video"
        ? (videoPackages[0] ?? VIDEO_PACKAGES[0]).id
        : (mixPackages[0] ?? PACKAGES[0]).id;
    const current = livePackages.find((pkg) => pkg.id === packageId) ?? (liveLoaded ? null : packageById(packageId));
    if (packageQuery && current?.id === packageQuery) return;
    if (!current || (tab === "mix" && current.category !== "mix") || (tab === "video" && current.category === "mix")) {
      setPackageId(nextDefault);
    }
  }, [tab, packageId, livePackages, mixPackages, videoPackages, packageQuery, liveLoaded]);

  const isPodcastTab = tab === "podcast";
  const podcastTier = isPodcastTab
    ? (podcast?.tiers.find((item) => item.id === podcastId) ?? podcast?.tiers[0] ?? null)
    : null;
  const podcastQuote =
    podcast && podcastTier
      ? quotePodcastBooking({
          tier: podcastTier,
          settings: podcast.settings,
          queueSkipFee: podcast.queueSkipFee,
          rush,
          queueSkip,
          extraRevision,
          extraRevisionFee: podcast.extraRevisionFee,
          payment,
        })
      : null;

  const selected = podcastTier
    ? podcastToMixPackage(podcastTier)
    : (livePackages.find((pkg) => pkg.id === packageId) ??
        (liveLoaded ? (tab === "video" ? videoPackages[0] : mixPackages[0]) ?? livePackages[0] : packageById(packageId)) ??
        ALL_BOOK_PACKAGES[0]);
  const { addons, policy } = studio;
  const skipAddon = addons["queue-skip"];
  const rushAddon = addons.rush;
  const extraAddon = addons["extra-revision"];
  const isMix = selected.category === "mix";
  const needsFiles = packageNeedsClientFiles(selected);
  const rushAllowed =
    podcast && podcastTier
      ? podcastAllowsRush(podcastTier, podcast.settings)
      : rushAddon.visible && packageAllowsRushTurnaround(selected.id);
  const rushOn = rushAllowed && rush;
  const queueSkipAllowed =
    podcast && podcastTier
      ? podcastAllowsQueueSkip(podcastTier, podcast.settings)
      : skipAddon.visible && packageAllowsQueueSkipAddon(selected.id);
  const queueSkipOn = queueSkipAllowed && queueSkip;
  const queueSkipPackage =
    liveQueueSkip ??
    (mixPackages.length ? mixPackages : PACKAGES).find((pkg) => pkg.id === "queue-skip") ?? packageById("queue-skip");
  const queueSkipListPrice =
    podcast && podcastTier
      ? podcast.queueSkipFee
      : resolvePackagePrice(queueSkipPackage ?? { id: "queue-skip", price: QUEUE_SKIP_FEE }, siteSettings, nowMs)
          .amount;
  const queueSkipFee = queueSkipOn ? queueSkipListPrice : 0;
  const extraListPrice = podcast && podcastTier && podcast.extraRevisionFee !== undefined ? podcast.extraRevisionFee : extraRevisionPrice(studio);
  const extraOn = extraRevision && extraListPrice != null;
  const extraAlbumTrackFee = albumExtraTrackPrice(studio);
  const extraAlbumTrackCount = albumExtraTrackCount(selected.id, albumTracks);
  const extraAlbumTracksFee = albumExtraTracksFeeDollars(selected.id, albumTracks, extraAlbumTrackFee);
  const stemsOffered = packageOffersMixedStems(selected.id);
  const stemsSelected = stemsOffered && mixedStems;
  const stemsFee = mixedStemsFeeDollars(selected.id, stemsSelected, albumTracks);
  const selectedPriced = resolvePackagePrice(selected, siteSettings, nowMs);
  const subtotalCents =
    podcastQuote?.totalCents ??
    packageQuotedPriceCents({ ...selected, price: selectedPriced.amount }, rushOn, {
      extraRevision: extraOn,
      extraRevisionFee: extraListPrice ?? 0,
      mixedStems: stemsSelected,
      albumTracks,
      extraAlbumTrackFee,
      queueSkipFee,
    });
  const baseCents = podcastQuote?.baseCents ?? toCents(selectedPriced.amount);
  const totals = bookingTotals({ subtotalCents, baseCents, promo, payment });
  const total = totals.totalCents / 100;
  const due = totals.waived ? 0 : totals.dueCents / 100;
  const sessionStart = calendar === "ready" ? schedule.start : "";
  const windowWarning = sessionStart ? "" : dateInsideWindow(date, selected.days, rushOn, nowMs);
  const dateWarning =
    podcastTier && windowWarning && !rushAllowed
      ? `That date is inside the ${selected.days}-day window.`
      : windowWarning;

  const catalog = useMemo(() => {
    if (tab === "mix") {
      const source = mixPackages.length || liveLoaded ? mixPackages : [...PACKAGES, ...MIX_BUNDLE_PACKAGES];
      const cards = MIX_MASTER_CARD_IDS.map((id) => source.find((pkg) => pkg.id === id)).filter(
        (pkg): pkg is MixPackage => Boolean(pkg),
      );
      const selectedBundle = source.find((pkg) => pkg.id === packageId && isMixMasterBundleId(pkg.id));
      const extras = source.filter((pkg) => (pkg.id === "full-review" ? packageId === "full-review" : isCustomMix(pkg)));
      return [...cards, ...(selectedBundle ? [selectedBundle] : []), ...extras];
    }
    const video = videoPackages.length || liveLoaded ? videoPackages : VIDEO_PACKAGES;
    const bundles = bundlePackages.length || liveLoaded ? bundlePackages : BUNDLE_PACKAGES;
    return [...video, ...bundles];
  }, [tab, mixPackages, videoPackages, bundlePackages, packageId, liveLoaded]);

  function setTab(next: TabId, nextPackage?: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "video") params.delete("tab");
    else params.set("tab", next);
    params.delete("package");
    if (nextPackage) params.set("package", nextPackage);
    const query = params.toString();
    router.replace(query ? `/book?${query}` : "/book");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (isPodcastTab && !podcastQuote) return setError("Pick a podcast package.");
    if (name.trim().length < 2) return setError("Add the client's full legal name.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return setError("Add the client's date of birth.");
    if (!isEmail(emailValue)) return setError("Add a valid email.");
    if (title.trim().length < 2) {
      return setError(podcastTier ? "Add a podcast / episode name." : "Add a project / track name.");
    }
    if (schedule.meetingNeeded && calendar === "ready" && !sessionStart) return setError("Pick a date and time for your call.");
    if (schedule.meetingNeeded && !schedule.platform) return setError("Choose a call platform.");
    if (!sessionStart && !date) return setError("Pick the date you want delivery.");
    if (reference.trim() && !isHttpUrl(reference)) {
      return setError(
        podcastTier
          ? "Reference episode links need to start with http:// or https://."
          : "Reference song/video links need to start with http:// or https://.",
      );
    }

    if (needsFiles) {
      const link = (podcastTier ? podcastLink : isMix ? stemLink : footageLink || stemLink).trim();
      if (!file && !link) {
        return setError(
          podcastTier
            ? "Upload a ZIP, audio, or video file, or paste a Google Drive, Dropbox, or WeTransfer link."
            : "Upload a ZIP, stems, WAV, or video file, or paste a Google Drive, Dropbox, or WeTransfer link.",
        );
      }
      if (link && !isHttpUrl(link)) return setError("The file link needs to start with http:// or https://.");
      if (file && !isAllowedBookingFilename(file.name)) {
        return setError("Use ZIP/RAR/7Z, stems or WAV, or video (.mp4 .mov .webm).");
      }
      if (file && file.size > BOOKING_FILE_MAX_BYTES) {
        return setError("That file is over 2 GB. Send a Drive, Dropbox, or WeTransfer link instead.");
      }
    }

    if (!rightsCleared) {
      return setError("Confirm you have cleared rights for the files or footage you are submitting.");
    }

    if (!agreed) return setError("Read and agree to the 10K Underground Studio Service Agreement.");
    if (!validSignature(signature)) return setError("Type your full legal name (first and last) as your e-signature.");

    setPending(true);
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      let stemKey: string | undefined;
      let stemUrl: string | undefined;
      let stemName: string | undefined;
      let stemSize: number | undefined;
      if (needsFiles && file) {
        const uploaded = await uploadFileDirectToR2(file, "bookings", { skipMultipart: true });
        stemKey = uploaded.key;
        stemUrl = uploaded.url;
        stemName = file.name;
        stemSize = file.size;
      }

      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          dob,
          email: emailValue.trim(),
          returnEmail: emailValue.trim(),
          projectTitle: title.trim(),
          packageId: selected.id,
          date: sessionStart ? zonedDate(Date.parse(sessionStart)) : date,
          sessionStart,
          meetingNeeded: schedule.meetingNeeded,
          meetingPlatform: schedule.meetingNeeded ? schedule.platform : "",
          meetingNote: schedule.meetingNeeded ? schedule.note.trim() : "",
          promoCode: promo?.code ?? "",
          agreementAccepted: agreed,
          agreementVersion: agreement.version,
          signature: signature.trim(),
          rush: rushOn,
          queueSkip: queueSkipOn,
          extraRevision: extraOn,
          mixedStems: stemsSelected,
          albumTracks,
          referenceUrl: reference.trim(),
          mixNotes: isMix ? (podcastTier ? podcastNotes : mixNotes).trim() : "",
          editingNotes: isMix ? "" : (podcastTier ? podcastNotes : editingNotes).trim(),
          stemLink: isMix && needsFiles ? (podcastTier ? podcastLink : stemLink).trim() : "",
          footageLink: isMix ? "" : (podcastTier ? podcastLink : footageLink).trim(),
          expectedTotalCents: podcastQuote || liveLoaded ? totals.totalCents : undefined,
          payment,
          rightsCleared: true,
          stemKey,
          stemUrl,
          stemName,
          stemSize,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        url?: string | null;
        orderUrl?: string | null;
        code?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        if (data?.code === "slot") {
          setSchedule((current) => ({ ...current, start: "" }));
          setCalendarKey((k) => k + 1);
          setError(data.error ?? "That time is no longer available.");
          return;
        }
        if (response.status === 409) {
          const fresh = await fetchBookingConfig();
          if (fresh) {
            setStudio(fresh.config);
            setAgreement(fresh.agreement);
          }
          if (data?.code === "agreement") {
            setAgreed(false);
            setSignature("");
            setError(data.error ?? "The service agreement was updated.");
            return;
          }
          setContentKey((k) => k + 1);
          if (promo && /promo/i.test(data?.error ?? "")) setPromo(null);
          if (!podcastQuote) {
            setError(data?.error ?? "Pricing changed. Review the total and submit again.");
            return;
          }
        }
        if (podcastQuote && response.status === 409) {
          const fresh = await fetchPodcastCatalog();
          if (fresh) setPodcast(fresh);
          setError(data?.error ?? "Podcast pricing changed. Review the total and submit again.");
          return;
        }
        setError(`[save] ${formatHttpError(response, data, "The booking desk did not accept that.")}`);
        return;
      }
      const next = data.url || data.orderUrl;
      if (next) {
        window.location.href = next;
        return;
      }
      setSuccess(data.message ?? `Request received. Studio mail goes to ${studio.contactEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the booking desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  const mixFrom = (mixPackages[0] ?? PACKAGES[0])?.price ?? 75;
  const clipFrom = (clipPackages[0] ?? CLIP_PACKAGES[0])?.price ?? 25;
  const bundleFrom = (bundlePackages[0] ?? BUNDLE_PACKAGES[0])?.price ?? 650;
  const podcastFrom = podcast?.tiers.length ? Math.min(...podcast.tiers.map((item) => item.price)) : null;
  const podcastClipPacks = [
    { id: "clip-6", label: "6-Clip" },
    { id: "clip-20", label: "20-Clip" },
  ].flatMap((pack) => {
    const item = (clipPackages.length || liveLoaded ? clipPackages : CLIP_PACKAGES).find((row) => row.id === pack.id);
    return item ? [{ ...pack, price: resolvePackagePrice(item, siteSettings, nowMs).amount }] : [];
  });
  const showForm = tab !== "ai-master" && (!isPodcastTab || Boolean(podcastTier));
  const charged = (pkg: MixPackage) => resolvePackagePrice(pkg, siteSettings, nowMs).amount;
  const shownClips = clipPackages.length || liveLoaded ? clipPackages : CLIP_PACKAGES;
  const shownOther = (videoPackages.length || liveLoaded ? videoPackages : VIDEO_PACKAGES).filter((item) => !item.id.startsWith("clip-"));
  const shownBundles = (bundlePackages.length || liveLoaded ? bundlePackages : BUNDLE_PACKAGES).filter((item) => !item.id.startsWith("clip-"));
  const singleClip = shownClips.find((item) => item.id === "clip-single");
  const customMix = mixPackages.filter(isCustomMix);
  const mixChecklistEdited = JSON.stringify(studio.checklists.mix) !== JSON.stringify(DEFAULT_MIX_CHECKLIST);
  const podcastRevisions = podcastTier ? podcastTier.revisionsLabel || podcastRevisionsLabel(podcastTier.revisions) : "";
  const hideAiMaster = !addons["ai-master"].visible && !searchParams.get("masterJob");

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      <section className="relative overflow-visible rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 shadow-[0_0_40px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-7">
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#E11D2E]/12 via-transparent to-transparent"
          aria-hidden="true"
        />
        <p className="relative text-xs font-semibold tracking-[0.16em] text-[#E11D2E] uppercase">Studio booking</p>
        <h1 className="relative mt-2 font-display text-[clamp(1.85rem,5vw,2.75rem)] font-bold leading-[1.05] tracking-tight text-white">
          Book Me
        </h1>
        <p className="relative mt-3 hidden max-w-2xl text-sm leading-6 text-[#E5E7EB] sm:text-base md:block">
          {SERVICE_BOOKING_COPY}
        </p>
        <p className="relative mt-2 max-w-2xl truncate text-sm leading-6 text-[#E5E7EB] md:hidden">
          Flat rates · mix from {money(mixFrom)} · clips from {money(clipFrom)}
        </p>
        <div className="relative mt-5 flex flex-wrap gap-2 text-[11px] font-semibold sm:text-xs">
          <span className="rounded-full border border-white/12 bg-black/30 px-3 py-1.5 text-[#F8FAFC]">
            Mix from {money(mixFrom)}
          </span>
          <span className="rounded-full border border-white/12 bg-black/30 px-3 py-1.5 text-[#F8FAFC]">
            Clips from {money(clipFrom)}
          </span>
          <span className="rounded-full border border-[#E11D2E]/40 bg-[#E11D2E]/10 px-3 py-1.5 text-[#FF5C7C]">
            Bundle from {money(bundleFrom)}
          </span>
          {podcastFrom != null ? (
            <span className="rounded-full border border-white/12 bg-black/30 px-3 py-1.5 text-[#F8FAFC]">
              Podcast from {money(podcastFrom)}
            </span>
          ) : null}
        </div>
        <HeroPromoCallout callout={studio.heroCallout} className="mt-4" />
        <div className="relative mt-6">
          <BookServiceTabs tab={tab} onChange={(next) => setTab(next)} hideAiMaster={hideAiMaster} aiLabel={addons["ai-master"].title} />
        </div>
        <div className="relative mt-4 flex flex-wrap gap-3">
          {showForm ? (
            <a
              href="#book-form"
              className="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-[#CBD5E1] hover:text-[#E11D2E]"
            >
              Jump to form →
            </a>
          ) : null}
          <Link
            href="/bookings"
            className="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-[#CBD5E1] hover:text-[#E11D2E]"
          >
            My bookings
          </Link>
          <TipJarButton
            source="book"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-5 py-2.5 text-sm font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
          />
        </div>
      </section>

      <div id="book-packages" className="scroll-mt-24" />

      {tab === "ai-master" ? (
        hideAiMaster ? (
          <p className="mt-8 text-sm text-[#F8FAFC]">Instant AI Master is unavailable right now.</p>
        ) : (
          <>
            {studio.intros.aiMaster ? <p className="mt-6 max-w-3xl text-sm leading-6 text-[#F8FAFC]">{studio.intros.aiMaster}</p> : null}
            <InstantAiMasterGate />
          </>
        )
      ) : null}

      {/* Mix monitor sits under Book Me hero / tabs — above cards, prep, add-ons, and form */}
      {tab === "mix" ? (
        <div className="mt-8">
          <ABPlayer />
        </div>
      ) : tab === "video" ? (
        <div className="mt-8">
          <h2 className="font-display text-lg font-semibold text-foreground">Recent work samples</h2>
          <p className="mt-1 text-sm text-secondary">
            Client footage only — Video Clips, Visualizer / Lyric Video, and Video Editing.
          </p>
          <VideoPreviewShowcase
            onBookStyle={(nextPackageId) => {
              setPackageId(nextPackageId);
              document.getElementById("book-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </div>
      ) : null}

      {tab === "mix" ? (
        <>
          <div className="mt-6">
            <h2 className="font-display text-lg font-semibold text-white">Mix &amp; Master</h2>
            {studio.intros.mix ? <p className="mt-1 max-w-3xl text-sm leading-6 text-[#F8FAFC]">{studio.intros.mix}</p> : null}
            <div className="mt-3">
              <MixMasterCards
                packages={mixPackages.length || liveLoaded ? mixPackages : [...PACKAGES, ...MIX_BUNDLE_PACKAGES]}
                popularIds={popularIds}
                policy={policy}
                selectedId={packageId}
                onSelect={(id) => {
                  setPackageId(id);
                  if (!packageOffersMixedStems(id)) setMixedStems(false);
                  if (!packageAllowsQueueSkipAddon(id)) setQueueSkip(false);
                  if (!packageAllowsRushTurnaround(id)) setRush(false);
                }}
                settings={siteSettings}
                nowMs={nowMs}
              />
            </div>
          </div>

          {customMix.length ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {customMix.map((item) => (
                <PackageCard key={item.id} item={item} active={item.id === packageId} onSelect={setPackageId} featured={popularIds.includes(item.id)} settings={siteSettings} nowMs={nowMs} policy={policy} />
              ))}
            </div>
          ) : null}

          {mixChecklistEdited ? (
            <PodcastChecklist items={[...studio.checklists.mix, ...policyItems(policy)]} />
          ) : (
          <div className="mt-8 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-5">
            <h2 className="hidden font-display text-lg font-bold tracking-[-0.02em] text-white md:block">Prep checklist</h2>
            <ul className="mt-3 hidden space-y-2 text-sm leading-6 text-secondary md:block">
              {DEFAULT_MIX_CHECKLIST.map((item) => (
                <li key={item.text}>{item.text}</li>
              ))}
              {policyItems(policy).map((item) => (
                <li key={item.label}>
                  <span className="font-semibold text-white">{item.label}: </span>
                  {item.text}
                </li>
              ))}
            </ul>
            <details className="md:hidden">
              <summary className="cursor-pointer font-display text-lg font-bold tracking-[-0.02em] text-white">
                Prep checklist
              </summary>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-secondary">
                <li>Export 24-bit WAV stems or a stereo bounce, then zip or share a download link.</li>
                <li>
                  Mastering Only 2–3 business days · Vocal Mix 3–5 · Full Mix 5–7 · Full Album Mix &amp; Master 3–4
                  weeks. 3-Track / 5-Track packs redeem within 30 days. Queue Skip {money(30)} is separate from Rush
                  Turnaround +{money(50)}. Full Album rush is +{money(350)}.
                </li>
                {policyItems(policy).map((item) => (
                  <li key={item.label}>
                    <span className="font-semibold text-white">{item.label}: </span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </details>
          </div>
          )}
        </>
      ) : tab === "video" ? (
        <>
          <div className="mt-6">
            {studio.intros.video ? <p className="mb-4 max-w-3xl text-sm leading-6 text-[#F8FAFC]">{studio.intros.video}</p> : null}
            {shownClips.length ? <h3 className="mt-0 text-sm font-semibold tracking-wide text-gold uppercase">Video Clips</h3> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shownClips.map((item) => (
                <PackageCard
                  key={item.id}
                  item={item}
                  active={item.id === packageId}
                  onSelect={setPackageId}
                  featured={popularIds.includes(item.id)}
                  savings={clipPackSaveVsSingles({ id: item.id, price: charged(item) }, singleClip ? charged(singleClip) : undefined)}
                  policy={policy}
                  settings={siteSettings}
                  nowMs={nowMs}
                />
              ))}
            </div>

            {shownOther.length ? <h3 className="mt-6 overflow-visible text-sm font-semibold tracking-wide text-gold">Other Video</h3> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {shownOther.map((item) => (
                  <PackageCard
                    key={item.id}
                    item={item}
                    active={item.id === packageId}
                    onSelect={setPackageId}
                    featured={popularIds.includes(item.id)}
                    policy={policy}
                    settings={siteSettings}
                    nowMs={nowMs}
                  />
                ))}
            </div>
          </div>

          {shownBundles.length ? (
          <div className="mt-8">
            <h2 className="font-display text-lg font-semibold text-foreground">Bundle &amp; Save</h2>
            <p className="mt-1 hidden text-sm text-secondary md:block">
              Release bundles — no music video shoots included.
            </p>
            <p className="mt-1 text-sm text-secondary md:hidden">Release bundles — no music video shoots included.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {shownBundles.map((item) => (
                <PackageCard
                  key={item.id}
                  item={item}
                  active={item.id === packageId}
                  onSelect={setPackageId}
                  featured={popularIds.includes(item.id) || (!liveLoaded && item.id === "remote-drop")}
                  wide
                  policy={policy}
                  settings={siteSettings}
                  nowMs={nowMs}
                />
              ))}
            </div>
          </div>
          ) : null}
          <PodcastChecklist items={[...studio.checklists.video, ...policyItems(policy)]} />
        </>
      ) : null}

      {isPodcastTab && podcast ? (
        <>
          <PodcastCards
            catalog={podcast}
            policy={policy}
            samples={<PodcastSamples samples={studio.podcastSamples} />}
            selectedId={podcastTier?.id ?? ""}
            onSelect={setPodcastId}
            clipPacks={podcastClipPacks}
            onSelectClipPack={(id) => {
              setPackageId(id);
              setTab("video", id);
            }}
          />
          {podcastTier ? (
            <>
              <PodcastChecklist items={[...podcast.settings.checklist, ...policyItems(policy)]} />
              <PodcastAddons
                catalog={podcast}
                addons={addons}
                selected={podcastTier}
                queueSkipSelected={queueSkipOn}
                onToggleQueueSkip={() => setQueueSkip((current) => !current)}
                rushSelected={rushOn}
                onToggleRush={() => setRush((current) => !current)}
              />
            </>
          ) : null}
        </>
      ) : null}
      {isPodcastTab && !podcast ? (
        <div className="mt-8 min-h-40 text-sm text-[#F8FAFC]">
          {podcastFailed ? (
            <>
              <Banner tone="error">Podcast pricing could not load. Try again in a moment.</Banner>
              <button
                type="button"
                className={cx(primaryButton, "mt-3")}
                onClick={() => {
                  setPodcastFailed(false);
                  void fetchPodcastCatalog().then((next) => {
                    setPodcast(next);
                    setPodcastFailed(!next);
                  });
                }}
              >
                Try again
              </button>
            </>
          ) : (
            <p role="status">Loading podcast packages…</p>
          )}
        </div>
      ) : null}

      {tab !== "ai-master" && !isPodcastTab ? (
        <ServicesAddons
          queueSkip={queueSkipPackage ?? null}
          addons={addons}
          albumRush={mixPackages.find((pkg) => pkg.id === "album")?.rush ?? 350}
          queueSkipSelected={queueSkipOn}
          onToggleQueueSkip={() => {
            if (!packageAllowsQueueSkipAddon(packageId)) {
              setTab("mix");
              setPackageId((mixPackages[0] ?? PACKAGES[0]).id);
            }
            setQueueSkip((current) => !current);
          }}
          rushSelected={rushOn}
          onToggleRush={() => {
            if (!packageAllowsRushTurnaround(packageId)) {
              setTab("mix");
              setPackageId((mixPackages[0] ?? PACKAGES[0]).id);
            }
            setRush((current) => !current);
          }}
          settings={siteSettings}
          nowMs={nowMs}
        />
      ) : null}

      {tab !== "ai-master" && checkoutState === "success" ? (
        <div className="mt-6">
          <Banner tone="ok">Checkout confirmed. Send or update your project files below.</Banner>
          {checkoutBookingId ? (
            <BookingFilesForm
              bookingId={checkoutBookingId}
              defaultEmail={emailValue}
              defaultProject={title}
              podcast={isPodcastTab}
            />
          ) : null}
        </div>
      ) : null}
      {tab !== "ai-master" && checkoutState === "cancel" ? (
        <div className="mt-6">
          <Banner tone="error">Checkout was cancelled. You can submit the booking again when you are ready.</Banner>
        </div>
      ) : null}

      {showForm ? (
      <form id="book-form" onSubmit={onSubmit} className="mt-8 border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-xl font-semibold text-foreground">Book a session</h2>
        <p className="mt-1 text-sm text-muted">
          A confirmation notice goes to {studio.contactEmail}.
        </p>
        {podcastTier ? (
          <p className="mt-3 text-sm text-[#F8FAFC]" aria-live="polite">
            <span className="font-semibold text-white">{selected.name}</span> ·{" "}
            {podcastTurnaroundLabel(podcastTier)} · {podcastRevisions}
          </p>
        ) : null}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Full legal name" htmlFor="client-name" hint="Private booking record — not shown publicly.">
            <input
              id="client-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              className={inputClass}
            />
          </Field>
          <Field label="Date of birth" htmlFor="client-dob" hint="Private owner record only.">
            <input
              id="client-dob"
              type="date"
              value={dob}
              onChange={(event) => setDob(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field
            label="Email"
            htmlFor="client-email"
            hint="Owner replies and your delivery ZIP go here. Pre-filled when you are signed in."
          >
            <input
              id="client-email"
              type="email"
              value={emailValue}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              className={inputClass}
            />
          </Field>
          <Field label={podcastTier ? "Podcast / Episode Name" : "Project / Track Name"} htmlFor="project-title">
            <input id="project-title" value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
          </Field>
          {podcast && podcastTier ? (
          <Field label="Podcast Package" htmlFor="package-select">
            <select
              id="package-select"
              value={podcastTier.id}
              onChange={(event) => setPodcastId(event.target.value)}
              className={inputClass}
            >
              {PODCAST_GROUPS.map((group) => {
                const items = podcast.tiers.filter((item) => item.group === group.id);
                if (!items.length) return null;
                return (
                  <optgroup key={group.id} label={group.heading}>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {podcastBookingName(item)} · {money(item.price)} · {podcastTurnaroundLabel(item)}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </Field>
          ) : (
          <Field label="Package" htmlFor="package-select">
            <select
              id="package-select"
              value={packageId}
              onChange={(event) => {
                const next = event.target.value;
                setPackageId(next);
                if (!packageOffersMixedStems(next)) setMixedStems(false);
                if (!packageAllowsQueueSkipAddon(next)) setQueueSkip(false);
                if (!packageAllowsRushTurnaround(next)) setRush(false);
              }}
              className={inputClass}
            >
              {catalog.map((item) => {
                const priced = resolvePackagePrice(item, siteSettings, nowMs);
                return (
                  <option key={item.id} value={item.id}>
                    {item.name} · {money(priced.amount)} ·{" "}
                    {item.category === "mix" &&
                    (MIX_MASTER_CARD_IDS.includes(item.id as (typeof MIX_MASTER_CARD_IDS)[number]) ||
                      isMixMasterBundleId(item.id))
                      ? mixMasterTurnaroundLabel(item)
                      : packageTurnaroundLabel(item)}
                  </option>
                );
              })}
            </select>
          </Field>
          )}
          {sessionStart ? null : (
          <Field label="Desired delivery date" htmlFor="desired-date" hint="The date you want delivery.">
            <input
              id="desired-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={inputClass}
            />
          </Field>
          )}
          <Field
            label={podcastTier ? "Reference Episode (Optional)" : "Reference Song / Video (Optional)"}
            htmlFor="reference-url"
            hint="Optional sound or look reference."
          >
            <input
              id="reference-url"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder={
                podcastTier
                  ? "Optional — paste a YouTube, Spotify, Apple Podcasts, or Drive link showing the sound or look you want"
                  : "Optional — paste a YouTube, Spotify, TikTok, IG, or Drive link showing the sound or look you want"
              }
              className={inputClass}
            />
          </Field>
        </div>

        <SchedulePicker value={schedule} onChange={setSchedule} onStatus={setCalendar} reloadKey={calendarKey} />

        {queueSkipAllowed ? (
          <label className="mt-4 flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              checked={queueSkip}
              onChange={(event) => setQueueSkip(event.target.checked)}
              className="mt-1 h-4 w-4 accent-gold"
            />
            <span>
              {skipAddon.title}. Adds <span className={moneyClassName}>{money(queueSkipListPrice)}</span>. {skipAddon.description}
            </span>
          </label>
        ) : null}
        {rushAllowed ? (
          <label className="mt-4 flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              checked={rush}
              onChange={(event) => setRush(event.target.checked)}
              className="mt-1 h-4 w-4 accent-gold"
            />
            <span>
              {rushAddon.title}. Adds <span className={moneyClassName}>{money(selected.rush)}</span> on top of{" "}
              {selected.name}. This is separate from Queue Skip. Standard turnaround is{" "}
              {podcastTier
                ? podcastTurnaroundLabel(podcastTier)
                : selected.category === "mix" &&
              (MIX_MASTER_CARD_IDS.includes(selected.id as (typeof MIX_MASTER_CARD_IDS)[number]) ||
                isMixMasterBundleId(selected.id))
                ? mixMasterTurnaroundLabel(selected)
                : packageTurnaroundLabel(selected)}
              .{rushAddon.turnaround ? ` Rush: ${rushAddon.turnaround}.` : ""}
            </span>
          </label>
        ) : podcastTier || !rushAddon.visible ? null : (
          <p className="mt-4 text-sm text-secondary">{skipAddon.description} Rush Turnaround is a separate add-on on eligible packages.</p>
        )}
        {extraListPrice != null ? (
        <label className="mt-3 flex items-start gap-3 text-sm text-secondary">
          <input
            type="checkbox"
            checked={extraRevision}
            onChange={(event) => setExtraRevision(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
          />
          <span>
            {extraAddon.title}. Adds <span className={moneyClassName}>{money(extraListPrice)}</span> for one more pass{" "}
            {podcastTier
              ? podcastTier.revisions > 0 || podcastTier.revisionsLabel
                ? `beyond the ${podcastRevisions} included.`
                : "on this package."
              : selected.revisionsLabel
                ? `beyond the ${selected.revisionsLabel} included.`
                : "beyond the 2–3 included revisions."}
            {extraAddon.description ? ` ${extraAddon.description}` : ""}
            <AddonBadges addon={extraAddon} />
            <AddonMeta addon={extraAddon} />
          </span>
        </label>
        ) : null}
        {selected.id === "album" ? (
          <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3.5 text-sm text-secondary">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="album-track-count" className="font-semibold text-white">
                Album track count ({ALBUM_INCLUDED_TRACKS} tracks included)
              </label>
              <input
                id="album-track-count"
                type="number"
                min={ALBUM_INCLUDED_TRACKS}
                max={40}
                value={albumTracks}
                onChange={(event) =>
                  setAlbumTracks(
                    Math.min(40, Math.max(ALBUM_INCLUDED_TRACKS, Math.round(Number(event.target.value) || ALBUM_INCLUDED_TRACKS))),
                  )
                }
                className="w-24 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-sm text-foreground"
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">
              Each additional track beyond {ALBUM_INCLUDED_TRACKS} is{" "}
              <span className={moneyClassName}>+{money(extraAlbumTrackFee)}</span>.
              {extraAlbumTrackCount > 0 ? (
                <>
                  {" "}
                  Adding {extraAlbumTrackCount} additional {extraAlbumTrackCount === 1 ? "track" : "tracks"}:{" "}
                  <span className={moneyClassName}>+{money(extraAlbumTracksFee)}</span>.
                </>
              ) : null}
            </p>
          </div>
        ) : null}
        {stemsOffered ? (
          <label className="mt-3 flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              checked={stemsSelected}
              onChange={(event) => setMixedStems(event.target.checked)}
              className="mt-1 h-4 w-4 accent-gold"
            />
            <span>
              Individual mixed stems. Adds{" "}
              <span className={moneyClassName}>{money(mixedStemsFeeDollars(selected.id, true, albumTracks))}</span>
              {" "}
              ({money(MIXED_STEMS_FEE_PER_TRACK)} per track
              {selected.id.endsWith("-3")
                ? " × 3 tracks"
                : selected.id.endsWith("-5")
                  ? " × 5 tracks"
                  : selected.id === "album"
                    ? ` × ${albumTracks} tracks`
                    : ""}
              ).
            </span>
          </label>
        ) : null}
        {dateWarning ? <p className="mt-3 text-sm text-gold">{dateWarning}</p> : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {podcastTier ? (
            <Field
              label={podcastTier.group === "audio" ? "Audio Notes" : podcastTier.group === "bundle" ? "Audio & Editing Notes" : "Editing Notes"}
              htmlFor="podcast-notes"
            >
              <textarea
                id="podcast-notes"
                value={podcastNotes}
                onChange={(event) => setPodcastNotes(event.target.value)}
                rows={4}
                className={inputClass}
                placeholder={
                  podcastTier.group === "audio"
                    ? "Who is on each mic, noise to remove, loudness target, intro or outro music…"
                    : "Timestamps to cut, camera angles, pacing, intro or outro, branding…"
                }
              />
            </Field>
          ) : isMix ? (
            <Field label="Mixing Notes" htmlFor="mix-notes">
              <textarea
                id="mix-notes"
                value={mixNotes}
                onChange={(event) => setMixNotes(event.target.value)}
                rows={4}
                className={inputClass}
                placeholder="Balance, effects, loudness targets, arrangement notes…"
              />
            </Field>
          ) : (
            <Field label="Editing Notes" htmlFor="editing-notes">
              <textarea
                id="editing-notes"
                value={editingNotes}
                onChange={(event) => setEditingNotes(event.target.value)}
                rows={4}
                className={inputClass}
                placeholder="Share timestamps to cut, pacing/vibe, caption style, color look, text overlays, or any specific edits you want..."
              />
            </Field>
          )}
          {podcastTier ? (
            <div className="space-y-4">
              <Field
                label={podcastTier.group === "audio" ? "Audio upload" : "Footage upload"}
                htmlFor="stem-upload"
                hint={
                  podcastTier.group === "audio"
                    ? `ZIP, WAV, or MP3. Direct upload up to ${formatBookingBytes(BOOKING_FILE_MAX_BYTES)}. Name files clearly (Host, Guest, Mic 1, etc.) and zip them (recommended), or share a Google Drive / Dropbox / WeTransfer link.`
                    : `Client-supplied footage required. Direct upload up to ${formatBookingBytes(BOOKING_FILE_MAX_BYTES)}. For raw camera files and separate audio tracks, share a Google Drive / Dropbox / WeTransfer link.`
                }
              >
                <input
                  id="stem-upload"
                  type="file"
                  accept={BOOKING_FILE_ACCEPT}
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
              </Field>
              <Field
                label={podcastTier.group === "audio" ? "Or a Drive / Dropbox / WeTransfer link" : "Footage link (Drive / Dropbox / WeTransfer)"}
                htmlFor="podcast-link"
              >
                <input
                  id="podcast-link"
                  value={podcastLink}
                  onChange={(event) => setPodcastLink(event.target.value)}
                  placeholder="https://drive.google.com/..."
                  className={inputClass}
                />
              </Field>
            </div>
          ) : needsFiles ? (
            <div className="space-y-4">
              <Field
                label="File upload"
                htmlFor="stem-upload"
                hint={`ZIP, stems, WAV, or video. Direct upload up to ${formatBookingBytes(BOOKING_FILE_MAX_BYTES)}. Large files never go through email. Name files clearly (Lead Vox, Adlibs, Kick, 808, etc.) and zip them (recommended), or share a Google Drive / Dropbox / WeTransfer link.`}
              >
                <input
                  id="stem-upload"
                  type="file"
                  accept={BOOKING_FILE_ACCEPT}
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
              </Field>
              <Field label="Or a Drive / Dropbox / WeTransfer link" htmlFor={isMix ? "stem-link" : "footage-link"}>
                <input
                  id={isMix ? "stem-link" : "footage-link"}
                  value={isMix ? stemLink : footageLink}
                  onChange={(event) => (isMix ? setStemLink(event.target.value) : setFootageLink(event.target.value))}
                  placeholder="https://drive.google.com/..."
                  className={inputClass}
                />
              </Field>
            </div>
          ) : isMix ? (
            <div className="rounded-xl border border-line bg-canvas p-4 text-sm leading-6 text-secondary">
              <p className="font-semibold text-foreground">No stems required</p>
              <p className="mt-2">
                {selected.name} uses your reference link and notes. Add a reference URL above when you have one.
              </p>
            </div>
          ) : null}
        </div>

        <BookingPromoField promo={promo} baseCents={baseCents} onChange={setPromo} />

        <fieldset className="mt-5">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">Payment</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentCard
              active={payment === "deposit"}
              onClick={() => setPayment("deposit")}
              title="50% deposit"
              detail={`${money(Math.round(totals.totalCents / 2) / 100)} today, the rest when delivered.`}
            />
            <PaymentCard
              active={payment === "full"}
              onClick={() => setPayment("full")}
              title="Pay in full"
              detail={`${money(total)} today.`}
            />
          </div>
          <PolicyNote policy={policy} className="mt-3" />
        </fieldset>

        <label className="mt-5 flex items-start gap-3 border border-line bg-canvas p-3 text-sm leading-6 text-secondary">
          <input
            type="checkbox"
            checked={rightsCleared}
            onChange={(event) => setRightsCleared(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
            required
          />
          <span>
            {consentCopy ||
              "I confirm I have cleared rights for the stems, track, and/or footage I'm submitting. Studio services do not include copyright clearance, sample clearance, or on-location filming."}
          </span>
        </label>

        <AgreementSigner agreement={agreement} accepted={agreed} signature={signature} onAccepted={setAgreed} onSignature={setSignature} />

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className={cx("text-sm text-secondary", moneyClassName)}>
            <div className="flex justify-between gap-6">
              <span>Total</span>
              <span className="font-semibold text-foreground">{money(total)}</span>
            </div>
            {podcastQuote ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>{selected.name}</span>
                <span>{money(podcastQuote.baseCents / 100)}</span>
              </div>
            ) : null}
            {podcastQuote?.rushCents ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>Includes Rush Turnaround</span>
                <span>+{money(podcastQuote.rushCents / 100)}</span>
              </div>
            ) : null}
            {extraAlbumTracksFee > 0 ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>
                  Additional album {extraAlbumTrackCount === 1 ? "track" : "tracks"} ({extraAlbumTrackCount} × {money(extraAlbumTrackFee)})
                </span>
                <span>+{money(extraAlbumTracksFee)}</span>
              </div>
            ) : null}
            {extraOn ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>Includes extra revision</span>
                <span>+{money(extraListPrice ?? 0)}</span>
              </div>
            ) : null}
            {stemsFee > 0 ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>Includes mixed stems</span>
                <span>+{money(stemsFee)}</span>
              </div>
            ) : null}
            {queueSkipFee > 0 ? (
              <div className="mt-1 flex justify-between gap-6 text-xs">
                <span>Includes Queue Skip</span>
                <span>+{money(queueSkipFee)}</span>
              </div>
            ) : null}
            {totals.discountCents > 0 ? (
              <div className="mt-1 flex justify-between gap-6 text-xs text-[#FF8FA3]">
                <span>Promo {promo?.code}</span>
                <span>−{money(totals.discountCents / 100)}</span>
              </div>
            ) : null}
            <div className="mt-1 flex justify-between gap-6 font-semibold text-gold">
              <span>Due today</span>
              <span data-due-today>{money(due)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-6 text-xs">
              <span>Balance on completion</span>
              <span data-balance>{money(totals.balanceCents / 100)}</span>
            </div>
          </div>
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success) || !rightsCleared || !agreed || !signature.trim()}>
            {pending ? "Sending request…" : `Checkout booking · ${money(due)} due`}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">
          Bookings check out through this form (deposit or pay in full) — they are not added to the beat lease cart.
        </p>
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
      ) : null}
    </div>
  );
}

function isCustomMix(pkg: MixPackage) {
  return pkg.category === "mix" && !packageById(pkg.id);
}

function BookServiceTabs({ tab, onChange, hideAiMaster, aiLabel }: { tab: TabId; onChange: (next: TabId) => void; hideAiMaster: boolean; aiLabel: string }) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const [pill, setPill] = useState({ left: 0, top: 0, width: 0, height: 0, ready: false });

  useLayoutEffect(() => {
    const list = listRef.current;
    const active = buttonRefs.current[tab];
    if (!list || !active) return;

    const measure = () => {
      setPill({
        left: active.offsetLeft,
        top: active.offsetTop,
        width: active.offsetWidth,
        height: active.offsetHeight,
        ready: true,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    observer.observe(active);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [tab, hideAiMaster, aiLabel]);

  return (
    <div ref={listRef} className="book-subtabs" role="tablist" aria-label="Book Me services">
      <span
        className="book-subtab-pill"
        aria-hidden="true"
        style={{
          width: pill.width,
          height: pill.height,
          transform: `translate(${pill.left}px, ${pill.top}px)`,
          opacity: pill.ready ? 1 : 0,
        }}
      />
      {BOOK_TABS.filter((item) => !(hideAiMaster && item.id === "ai-master")).map((item) => {
        const active = item.id === tab;
        return (
          <button
            key={item.id}
            ref={(node) => {
              buttonRefs.current[item.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            id={`book-tab-${item.id}`}
            className="book-subtab"
            onClick={() => onChange(item.id)}
          >
            {item.id === "ai-master" ? aiLabel : item.label}
          </button>
        );
      })}
    </div>
  );
}

function ServicesAddons({
  queueSkip,
  addons,
  albumRush,
  queueSkipSelected,
  onToggleQueueSkip,
  rushSelected,
  onToggleRush,
  settings,
  nowMs,
}: {
  queueSkip: MixPackage | null;
  addons: StudioPublicConfig["addons"];
  albumRush: number;
  queueSkipSelected: boolean;
  onToggleQueueSkip: () => void;
  rushSelected: boolean;
  onToggleRush: () => void;
  settings: SiteSettings;
  nowMs: number;
}) {
  const priced = queueSkip ? resolvePackagePrice(queueSkip, settings, nowMs) : null;
  const skip = addons["queue-skip"];
  const rush = addons.rush;
  if (!skip.visible && !rush.visible) return null;
  const rushCustom = rush.price != null || rush.salePrice != null;
  const rushCopy =
    rushCustom && rush.description === RUSH_TURNAROUND_COPY
      ? "Separate add-on for faster delivery. Does not replace Queue Skip. Select both for front-of-line intake and faster delivery."
      : rush.description;
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      {skip.visible ? (
      <button
        type="button"
        onClick={onToggleQueueSkip}
        aria-pressed={queueSkipSelected}
        className={cx(
          "editorial-card rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl sm:p-5",
          queueSkipSelected ? "is-selected" : "border-white/[0.1]",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-base font-bold tracking-[-0.02em] text-white">{skip.title}</p>
            <AddonBadges addon={skip} regular={priced?.regular} current={priced?.amount} />
            <p className="mt-1 text-sm leading-5 text-[#F8FAFC]">{skip.description}</p>
            <AddonMeta addon={skip} />
          </div>
          <p className="shrink-0 font-display text-lg font-bold text-[#E11D2E]">
            {priced ? <SalePrice priced={priced} amountClassName="font-display text-lg font-bold text-[#E11D2E]" /> : money(30)}
          </p>
        </div>
      </button>
      ) : null}
      {rush.visible ? (
      <button
        type="button"
        onClick={onToggleRush}
        aria-pressed={rushSelected}
        className={cx(
          "editorial-card rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl sm:p-5",
          rushSelected ? "is-selected" : "border-white/[0.1]",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-base font-bold tracking-[-0.02em] text-white">{rush.title}</p>
            <AddonBadges addon={rush} regular={rush.price ?? RUSH_DISPLAY_DEFAULT} current={addonPrice(rush, RUSH_DISPLAY_DEFAULT)} />
            <p className="mt-1 text-sm leading-5 text-[#F8FAFC]">{rushCopy}</p>
            <AddonMeta addon={rush} />
          </div>
          <p className="shrink-0 text-right font-display text-sm font-bold text-[#E11D2E]">
            +{money(addonPrice(rush, RUSH_DISPLAY_DEFAULT))}
            {rush.price == null ? <span className="mt-1 block text-xs font-semibold text-[#F8FAFC]">Album +{money(albumRush)}</span> : null}
          </p>
        </div>
      </button>
      ) : null}
    </div>
  );
}

function PackageCard({
  item,
  active,
  onSelect,
  featured,
  wide,
  savings,
  settings,
  nowMs,
  policy,
}: {
  policy: StudioPolicy;
  item: MixPackage;
  active: boolean;
  onSelect: (id: string) => void;
  featured?: boolean;
  wide?: boolean;
  savings?: number | null;
  settings: SiteSettings;
  nowMs: number;
}) {
  const priced = resolvePackagePrice(item, settings, nowMs);
  const saveAmount = saveBadgeAmount(item.saveBadge, savings ?? (priced.onSale ? priced.regular - priced.amount : null));
  const includes = () => (
    <ul className="mt-4 space-y-2 text-sm text-[#D1D5DB]">
      {item.includes.map((line) => (
        <li key={line} className="flex gap-2">
          <span className="mt-0.5 text-[#C81D48]" aria-hidden="true">
            ✓
          </span>
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className={cx(
        "editorial-card rounded-2xl border bg-white/[0.03] p-5 text-left backdrop-blur-xl sm:p-6",
        active || featured ? "is-selected" : "border-white/[0.1]",
        wide && "sm:col-span-2",
      )}
    >
      <button type="button" onClick={() => onSelect(item.id)} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className={cx("font-display text-base font-bold tracking-[-0.02em] text-white", (active || featured) && "text-[#E11D2E]")}>
                {item.name}
              </p>
              {featured ? <PopularBadge /> : null}
              <SaveBadge amount={saveAmount} />
              <PromoBadge label={item.promoBadge} />
            </div>
            <p className="mt-2 hidden text-sm leading-6 text-[#94A3B8] md:block">{item.summary}</p>
          </div>
          <div className="shrink-0 text-right font-display text-lg font-bold tracking-tight text-[#E11D2E]">
            <SalePrice priced={priced} amountClassName="font-display text-lg font-bold text-[#E11D2E]" />
          </div>
        </div>
      </button>
      <div className="hidden md:block">{includes()}</div>
      <details className="mt-3 md:hidden">
        <summary className="cursor-pointer text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">See more</summary>
        {includes()}
      </details>
      <p className="mt-3 text-xs text-secondary md:mt-4">
        {(() => {
          const rush = packageRushLines(packageTurnaroundLabel(item), item.rush);
          return (
            <>
              <span className="block">{rush.standard}</span>
              <span className="block">{rush.rush}</span>
              {item.revisionsLabel ? <span className="block">Revisions: {item.revisionsLabel}</span> : null}
            </>
          );
        })()}
      </p>
      <CardDepositTerms price={priced.amount} policy={policy} />
    </div>
  );
}

function dateInsideWindow(date: string, turnaround: number, rush: boolean, nowMs: number) {
  if (!date || rush || !nowMs) return "";
  const target = new Date(`${date}T00:00:00`);
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (days < turnaround) {
    return `That date is inside the ${turnaround}-day window. Turn on rush if you need it sooner.`;
  }
  return "";
}

function PaymentCard({
  active,
  onClick,
  title,
  detail,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "rounded-md border p-4 text-left transition",
        active ? "border-gold bg-background" : "border-line bg-background hover:border-secondary",
      )}
    >
      <span className="block text-sm font-semibold text-foreground">{title}</span>
      <span className="mt-1 block text-sm text-secondary">{detail}</span>
    </button>
  );
}

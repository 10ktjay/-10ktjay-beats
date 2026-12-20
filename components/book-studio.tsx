"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ALL_BOOK_PACKAGES,
  BUNDLE_PACKAGES,
  CLIP_PACKAGES,
  PACKAGES,
  STUDIO_EMAIL,
  VIDEO_PACKAGES,
  packageById,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { cx, isEmail, isHttpUrl, money } from "@/lib/format";
import type { MixPackage } from "@/lib/types";
import { ABPlayer } from "@/components/ab-player";
import { VideoPreviewShowcase } from "@/components/video-preview-showcase";
import { Banner, Field, inputClass, primaryButton, PopularBadge } from "@/components/ui";

type TabId = "mix" | "video";
type Payment = "deposit" | "full";

function parseTab(value: string | null): TabId {
  if (value === "video" || value === "clips" || value === "bundles") return "video";
  return "mix";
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
  const tab = parseTab(searchParams.get("tab"));

  const [livePackages, setLivePackages] = useState<MixPackage[]>(ALL_BOOK_PACKAGES);
  const [popularIds, setPopularIds] = useState<string[]>(["remote-drop"]);
  const [consentCopy, setConsentCopy] = useState("");
  const [packageId, setPackageId] = useState<string>(tab === "video" ? VIDEO_PACKAGES[0].id : PACKAGES[0].id);
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [rush, setRush] = useState(false);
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
    fetch("/api/site/content")
      .then((response) => response.json())
      .then((data: {
        ok?: boolean;
        packages?: MixPackage[];
        popularIds?: string[];
        settings?: { terms_consent_copy?: string };
      }) => {
        if (!active || !data?.ok) return;
        if (data.packages?.length) setLivePackages(data.packages);
        if (data.popularIds?.length) setPopularIds(data.popularIds);
        if (data.settings?.terms_consent_copy) setConsentCopy(data.settings.terms_consent_copy);
      })
      .catch(() => {
        /* keep static catalog */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const nextDefault =
      tab === "video"
        ? (videoPackages[0] ?? VIDEO_PACKAGES[0]).id
        : (mixPackages[0] ?? PACKAGES[0]).id;
    const current = livePackages.find((pkg) => pkg.id === packageId) ?? packageById(packageId);
    if (!current || (tab === "mix" && current.category !== "mix") || (tab === "video" && current.category === "mix")) {
      setPackageId(nextDefault);
    }
  }, [tab, packageId, livePackages, mixPackages, videoPackages]);

  const selected =
    livePackages.find((pkg) => pkg.id === packageId) ?? packageById(packageId) ?? ALL_BOOK_PACKAGES[0];
  const isMix = selected.category === "mix";
  const rushFee = rush ? selected.rush : 0;
  const total = selected.price + rushFee;
  const due = payment === "full" ? total : total / 2;
  const dateWarning = dateInsideWindow(date, selected.days, rush);

  const catalog = useMemo(() => {
    if (tab === "mix") return mixPackages.length ? mixPackages : PACKAGES;
    const video = videoPackages.length ? videoPackages : VIDEO_PACKAGES;
    const bundles = bundlePackages.length ? bundlePackages : BUNDLE_PACKAGES;
    return [...video, ...bundles];
  }, [tab, mixPackages, videoPackages, bundlePackages]);

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "mix") params.delete("tab");
    else params.set("tab", "video");
    const query = params.toString();
    router.replace(query ? `/book?${query}` : "/book");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (name.trim().length < 2) return setError("Add the client's full legal name.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return setError("Add the client's date of birth.");
    if (!isEmail(email)) return setError("Add a valid email.");
    if (title.trim().length < 2) return setError("Add a project title.");
    if (!date) return setError("Pick the date you want delivery.");
    if (reference.trim() && !isHttpUrl(reference)) {
      return setError("Reference song/video links need to start with http:// or https://.");
    }

    if (isMix) {
      const link = stemLink.trim();
      if (!file && !link) return setError("Upload stems or paste a Google Drive, Dropbox, or WeTransfer link.");
      if (link && !isHttpUrl(link)) return setError("The stem link needs to start with http:// or https://.");
      if (file && file.size > 30 * 1024 * 1024) {
        return setError("That file is over 30 MB. Send a Drive, Dropbox, or WeTransfer link instead.");
      }
    } else {
      if (!footageLink.trim()) {
        return setError("Add a footage link (Google Drive, Dropbox, YouTube, IG, TikTok, etc.).");
      }
      if (!isHttpUrl(footageLink.trim())) return setError("Footage links need to start with http:// or https://.");
    }

    if (!rightsCleared) {
      return setError("Confirm you have cleared rights for the files or footage you are submitting.");
    }

    setPending(true);
    try {
      const { formatHttpError, uploadFileDirectToR2 } = await import("@/lib/upload-client");
      let stemKey: string | undefined;
      let stemUrl: string | undefined;
      let stemName: string | undefined;
      let stemSize: number | undefined;
      if (isMix && file) {
        const uploaded = await uploadFileDirectToR2(file, "bookings");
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
          email: email.trim(),
          projectTitle: title.trim(),
          packageId: selected.id,
          date,
          rush,
          referenceUrl: reference.trim(),
          mixNotes: isMix ? mixNotes.trim() : "",
          editingNotes: isMix ? "" : editingNotes.trim(),
          stemLink: isMix ? stemLink.trim() : "",
          footageLink: isMix ? "" : footageLink.trim(),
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
      } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "The booking desk did not accept that.")}`);
        return;
      }
      setSuccess(data.message ?? `Request received. Studio mail goes to ${STUDIO_EMAIL}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the booking desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Studio</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Book Me</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Mixing &amp; mastering plus remote video editing and clips. Flat rates, rush options, and a 50% deposit or
        pay-in-full. All video work is remote — send your footage; no on-location shoots.
      </p>

      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-line pb-px">
        {(
          [
            { id: "mix" as const, label: "Mixing & Mastering" },
            { id: "video" as const, label: "Video Production & Clips" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cx(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition duration-200",
              tab === item.id
                ? "border-gold text-foreground shadow-[0_1px_0_0_#e11d48]"
                : "border-transparent text-secondary hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "mix" ? (
        <>
          <div className="mt-6 rounded-2xl border border-line bg-panel p-4 sm:p-5">
            <h2 className="font-display text-lg font-semibold text-foreground">Prep checklist</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-secondary">
              <li>
                Export tracked-out stems or a stereo bounce as 24-bit WAV (48 kHz preferred) from Avid Pro Tools, FL
                Studio, Ableton Live, Logic Pro, Studio One, or Cubase.
              </li>
              <li>
                Name files clearly (Lead Vox, Adlibs, Kick, 808, etc.) and zip them, or share a Google Drive / Dropbox /
                WeTransfer link.
              </li>
              <li>
                Turnaround: Stereo Mastering 2 days (+$35 rush), Vocal Mix &amp; Master 4 days (+$50 rush), Full Stem Mix
                &amp; Master 7 days (+$75 rush), Full Album Mix &amp; Master 21 days (+$350 rush).
              </li>
            </ul>
          </div>

          <div className="mt-6 space-y-4">
            <ABPlayer />
            <PackageTable
              items={mixPackages.length ? mixPackages : PACKAGES}
              selectedId={packageId}
              onSelect={setPackageId}
            />
          </div>
        </>
      ) : (
        <>
          <div className="mt-6">
            <h2 className="font-display text-lg font-semibold text-foreground">Video Production &amp; Clips</h2>
            <p className="mt-1 text-sm text-secondary">
              Remote editing only — Short-Form Clips (tiered), Visualizer / Lyric Video, and Video Editing &amp; Color
              Grade using your footage.
            </p>

            <VideoPreviewShowcase
              onBookStyle={(nextPackageId) => {
                setPackageId(nextPackageId);
                document.getElementById("book-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />

            <h3 className="mt-5 text-sm font-semibold tracking-wide text-gold uppercase">Short-Form Clips</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(clipPackages.length ? clipPackages : CLIP_PACKAGES).map((item) => (
                <PackageCard
                  key={item.id}
                  item={item}
                  active={item.id === packageId}
                  onSelect={setPackageId}
                  featured={popularIds.includes(item.id)}
                />
              ))}
            </div>

            <h3 className="mt-6 text-sm font-semibold tracking-wide text-gold uppercase">Other video</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(videoPackages.length ? videoPackages : VIDEO_PACKAGES)
                .filter((item) => !item.id.startsWith("clip-"))
                .map((item) => (
                  <PackageCard
                    key={item.id}
                    item={item}
                    active={item.id === packageId}
                    onSelect={setPackageId}
                    featured={popularIds.includes(item.id)}
                  />
                ))}
            </div>
          </div>

          <div className="mt-8">
            <h2 className="font-display text-lg font-semibold text-foreground">Package Deals / Bundles</h2>
            <p className="mt-1 text-sm text-secondary">Remote release packs — no music video shoots included.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(bundlePackages.length ? bundlePackages : BUNDLE_PACKAGES).map((item) => (
                <PackageCard
                  key={item.id}
                  item={item}
                  active={item.id === packageId}
                  onSelect={setPackageId}
                  featured={popularIds.includes(item.id) || item.id === "remote-drop"}
                />
              ))}
            </div>
          </div>
        </>
      )}

      <form id="book-form" onSubmit={onSubmit} className="mt-8 border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-xl font-semibold text-foreground">Book a session</h2>
        <p className="mt-1 text-sm text-muted">
          Submissions post to /api/bookings. When Resend is connected, a notice goes to {STUDIO_EMAIL}.
        </p>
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
          <Field label="Email" htmlFor="client-email">
            <input
              id="client-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              className={inputClass}
            />
          </Field>
          <Field label="Project title" htmlFor="project-title">
            <input id="project-title" value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Package" htmlFor="package-select">
            <select
              id="package-select"
              value={packageId}
              onChange={(event) => setPackageId(event.target.value)}
              className={inputClass}
            >
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {money(item.price)} · {packageTurnaroundLabel(item)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desired delivery date" htmlFor="desired-date" hint="The date you want delivery.">
            <input
              id="desired-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field
            label="Reference Song / Video (Optional)"
            htmlFor="reference-url"
            hint="Optional sound or look reference."
          >
            <input
              id="reference-url"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Optional — paste a YouTube, Spotify, TikTok, IG, or Drive link showing the sound or look you want"
              className={inputClass}
            />
          </Field>
        </div>

        <label className="mt-4 flex items-start gap-3 text-sm text-secondary">
          <input
            type="checkbox"
            checked={rush}
            onChange={(event) => setRush(event.target.checked)}
            className="mt-1 h-4 w-4 accent-gold"
          />
          <span>
            Rush this project. Adds {money(selected.rush)} on top of {selected.name}. Standard turnaround is{" "}
            {packageTurnaroundLabel(selected)}.
          </span>
        </label>
        {dateWarning ? <p className="mt-3 text-sm text-gold">{dateWarning}</p> : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {isMix ? (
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
          {isMix ? (
            <div className="space-y-4">
              <Field
                label="Stem upload"
                htmlFor="stem-upload"
                hint="Prefer 24-bit WAV / ZIP. MP3, AIFF, and FLAC also accepted up to 30 MB."
              >
                <input
                  id="stem-upload"
                  type="file"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
              </Field>
              <Field label="Or a Drive / Dropbox / WeTransfer link" htmlFor="stem-link">
                <input
                  id="stem-link"
                  value={stemLink}
                  onChange={(event) => setStemLink(event.target.value)}
                  placeholder="https://drive.google.com/..."
                  className={inputClass}
                />
              </Field>
            </div>
          ) : (
            <div className="space-y-4">
              <Field
                label="Footage Link"
                htmlFor="footage-link"
                hint="Google Drive, Dropbox, YouTube, Instagram, TikTok, etc."
              >
                <input
                  id="footage-link"
                  value={footageLink}
                  onChange={(event) => setFootageLink(event.target.value)}
                  placeholder="https://drive.google.com/… or https://youtube.com/…"
                  className={inputClass}
                />
              </Field>
              <div className="rounded-xl border border-line bg-canvas p-4 text-sm leading-6 text-secondary">
                <p className="font-semibold text-foreground">Remote delivery only</p>
                <p className="mt-2">
                  Share finished audio and client footage via the footage link. There is no shoot location — all video
                  services are remote edit, color grade, visualizer, and short-form clips.
                </p>
              </div>
            </div>
          )}
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">Payment</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentCard
              active={payment === "deposit"}
              onClick={() => setPayment("deposit")}
              title="50% deposit"
              detail={`${money(due)} today, the rest when delivered.`}
            />
            <PaymentCard
              active={payment === "full"}
              onClick={() => setPayment("full")}
              title="Pay in full"
              detail={`${money(total)} today.`}
            />
          </div>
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="text-sm text-secondary">
            <div className="flex justify-between gap-6">
              <span>Total</span>
              <span className="font-semibold text-foreground">{money(total)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-6 font-semibold text-gold">
              <span>Due today</span>
              <span>{money(due)}</span>
            </div>
          </div>
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success) || !rightsCleared}>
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
    </div>
  );
}

function PackageTable({
  items,
  selectedId,
  onSelect,
}: {
  items: MixPackage[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="border border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Packages</h2>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line-soft text-left text-xs text-muted uppercase">
            <th className="px-4 py-2 font-semibold">Service</th>
            <th className="px-4 py-2 font-semibold">Turnaround</th>
            <th className="px-4 py-2 font-semibold text-right">Price</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const active = item.id === selectedId;
            return (
              <tr
                key={item.id}
                className={cx("border-b border-line-soft last:border-b-0", active ? "bg-row-hover" : "hover:bg-row-hover")}
              >
                <td className="px-4 py-3">
                  <button type="button" onClick={() => onSelect(item.id)} className="text-left">
                    <span className={cx("block font-semibold", active ? "text-gold" : "text-foreground")}>
                      {item.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{item.includes.join(" · ")}</span>
                  </button>
                </td>
                <td className="px-4 py-3 text-secondary">
                  {packageTurnaroundLabel(item)}
                  <span className="block text-xs text-muted">rush +{money(item.rush)}</span>
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gold">{money(item.price)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PackageCard({
  item,
  active,
  onSelect,
  featured,
}: {
  item: MixPackage;
  active: boolean;
  onSelect: (id: string) => void;
  featured?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      className={cx(
        "rounded-2xl border border-white/12 bg-[#0f0f13]/88 p-5 text-left backdrop-blur-xl transition sm:p-6",
        active || featured
          ? "border-[#C81D48] shadow-[0_0_24px_rgba(158,16,50,0.22)]"
          : "hover:border-[#C81D48]/40",
        featured && "sm:col-span-2",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className={cx("font-semibold text-white", (active || featured) && "text-[#C81D48]")}>{item.name}</p>
            {featured ? <PopularBadge /> : null}
          </div>
          <p className="mt-2 text-sm leading-6 text-[#D1D5DB]">{item.summary}</p>
        </div>
        <p className="shrink-0 text-lg font-semibold text-[#C81D48]">{money(item.price)}</p>
      </div>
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
      <p className="mt-4 text-xs text-secondary">
        {packageTurnaroundLabel(item)} · rush +{money(item.rush)}
      </p>
    </button>
  );
}

function dateInsideWindow(date: string, turnaround: number, rush: boolean) {
  if (!date || rush) return "";
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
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

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { VAULT_FILES } from "@/lib/catalog";
import { ROYALTIES_GUIDE } from "@/lib/rights";
import { cx } from "@/lib/format";
import { formatTrackLabel } from "@/lib/track-label";
import type { PreviewMode, StorefrontPack } from "@/lib/types";
import { formatDuration, releaseTypeLabel, type VaultRelease } from "@/lib/vault";
import { BeatCardScrubber } from "@/components/beat-card-scrubber";
import { FreebieModal } from "@/components/freebie-modal";
import { PreviewModeToggle } from "@/components/preview-mode-toggle";
import { TipJarButton } from "@/components/tip-jar";
import { useStudio } from "@/components/studio-provider";
import { playButton, primaryButton } from "@/components/ui";

export function VaultView({ releases = [] }: { releases?: VaultRelease[] }) {
  const { playTrack, track } = useStudio();
  const [unlocked, setUnlocked] = useState(false);
  const [openGuide, setOpenGuide] = useState<string | null>(ROYALTIES_GUIDE[0]?.id ?? null);
  const [openRelease, setOpenRelease] = useState<string | null>(releases[0]?.id ?? null);
  const [packs, setPacks] = useState<StorefrontPack[]>([]);
  const [previewModes, setPreviewModes] = useState<Record<string, PreviewMode>>({});
  const [freebie, setFreebie] = useState<StorefrontPack | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { packs?: StorefrontPack[] }) => {
        if (!active) return;
        setPacks((data.packs ?? []).filter((pack) => pack.kind === "vault" || pack.isFreebie));
      })
      .catch(() => {
        if (!active) setPacks([]);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 pb-28">
      <p className="micro-label">Members</p>
      <h1 className="mt-2 font-display text-[clamp(1.85rem,5vw,2.75rem)] font-bold tracking-[-0.035em] text-white">
        Member vault
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#94A3B8]">
        Beat tapes, DJ mixes, and member downloads. Published releases respect your membership tier. Flip the preview
        to sample locked Insider / VIP files — that toggle does not start a subscription.
      </p>
      <div className="mt-4">
        <TipJarButton
          source="vault"
          className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-4 text-sm font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
        />
      </div>

      {packs.length > 0 ? (
        <section className="mt-8 border border-line bg-panel">
          <div className="border-b border-line px-4 py-4">
            <p className="text-xs font-semibold tracking-wide text-gold uppercase">Vault &amp; freebies</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Preview &amp; unlock</h2>
          </div>
          <ul className="divide-y divide-line">
            {packs.map((pack) => {
              const mode = previewModes[pack.id] ?? "full";
              const audio =
                mode === "layers" && pack.layersPreviewUrl ? pack.layersPreviewUrl : pack.previewUrl;
              return (
                <li key={pack.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {formatTrackLabel({
                          title: pack.title,
                          bpm: pack.bpm,
                          key: pack.key,
                          genre: pack.genre || "Vault",
                        })}
                      </p>
                      {pack.previewModeEnabled ? (
                        <div className="mt-2">
                          <PreviewModeToggle
                            mode={mode}
                            onChange={(next) => {
                              setPreviewModes((map) => ({ ...map, [pack.id]: next }));
                              const nextAudio =
                                next === "layers" && pack.layersPreviewUrl
                                  ? pack.layersPreviewUrl
                                  : pack.previewUrl;
                              if (!nextAudio || track?.id !== `vault-${pack.id}`) return;
                              playTrack({
                                id: `vault-${pack.id}`,
                                title: pack.title,
                                style: pack.genre || "Vault",
                                genre: pack.genre || "Vault",
                                mood: "Vault",
                                bpm: pack.bpm || 0,
                                key: pack.key || "—",
                                tags: ["vault"],
                                audio: nextAudio,
                                layersAudio: pack.layersPreviewUrl,
                                previewModeEnabled: pack.previewModeEnabled,
                                gradient: "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #e11d48 140%)",
                                coverUrl: pack.coverUrl,
                                publishedAt: pack.createdAt.slice(0, 10),
                              });
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {audio ? (
                        <button
                          type="button"
                          className={cx(playButton, "h-8 w-8")}
                          aria-label={`Preview ${pack.title}`}
                          onClick={() =>
                            playTrack({
                              id: `vault-${pack.id}`,
                              title: pack.title,
                              style: pack.genre || "Vault",
                              genre: pack.genre || "Vault",
                              mood: "Vault",
                              bpm: pack.bpm || 0,
                              key: pack.key || "—",
                              tags: ["vault"],
                              audio,
                              layersAudio: pack.layersPreviewUrl,
                              previewModeEnabled: pack.previewModeEnabled,
                              gradient: "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #e11d48 140%)",
                              coverUrl: pack.coverUrl,
                              publishedAt: pack.createdAt.slice(0, 10),
                            })
                          }
                        >
                          ▶
                        </button>
                      ) : null}
                      {pack.isFreebie ? (
                        <button
                          type="button"
                          className={cx(primaryButton, "h-8 px-3 text-xs")}
                          onClick={() => setFreebie(pack)}
                        >
                          Get free
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {audio ? (
                    <div className="mt-3">
                      <BeatCardScrubber trackId={`vault-${pack.id}`} src={audio} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {freebie ? (
        <FreebieModal uploadId={freebie.id} title={freebie.title} onClose={() => setFreebie(null)} />
      ) : null}

      <section className="mt-8 border border-line bg-panel">
        <div className="border-b border-line px-4 py-4">
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Vault releases</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Beat tapes &amp; DJ mixes</h2>
          <p className="mt-2 text-sm leading-6 text-secondary">
            Published projects from the underground desk. Empty until the first drop is uploaded to R2 and marked live.
          </p>
        </div>

        {releases.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="font-display text-lg font-semibold text-foreground">No releases yet</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              When beat tapes and DJ mixes go live, they will appear here with cover art, tracklists, and tier access.
              Check back after the next vault drop.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {releases.map((release) => {
              const open = openRelease === release.id;
              return (
                <li key={release.id}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-4 px-4 py-4 text-left transition hover:bg-row-hover"
                    aria-expanded={open}
                    onClick={() => setOpenRelease(open ? null : release.id)}
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-line bg-canvas">
                      {release.coverUrl ? (
                        <img src={release.coverUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full place-items-center text-[10px] font-semibold tracking-wide text-muted uppercase">
                          Cover
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">{release.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        {releaseTypeLabel(release.type)}
                        {release.releaseDate ? ` · ${release.releaseDate}` : ""}
                        {` · ${release.minTier} tier`}
                        {release.tracks.length ? ` · ${release.tracks.length} tracks` : ""}
                      </p>
                    </div>
                    <span className="text-gold">{open ? "−" : "+"}</span>
                  </button>
                  {open ? (
                    <ol className="border-t border-line-soft bg-canvas px-4 py-3">
                      {release.tracks.length === 0 ? (
                        <li className="py-2 text-sm text-muted">Tracklist coming soon.</li>
                      ) : (
                        release.tracks.map((track) => {
                          const duration = formatDuration(track.durationSec);
                          return (
                            <li
                              key={track.id}
                              className="flex items-center justify-between gap-3 border-b border-line-soft py-2 text-sm last:border-b-0"
                            >
                              <span className="text-secondary">
                                <span className="mr-2 text-muted tabular-nums">{track.trackNumber}.</span>
                                <span className="font-medium text-foreground">{track.title}</span>
                              </span>
                              <span className="shrink-0 text-xs text-muted">
                                {duration ?? (track.allowOfflineDownload ? "Downloadable" : "Stream")}
                              </span>
                            </li>
                          );
                        })
                      )}
                    </ol>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mt-8 flex items-center justify-between gap-4 border border-line bg-panel px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-foreground">{unlocked ? "Previewing unlocked downloads" : "Vault locked"}</p>
          <p className="text-xs text-muted">Preview unlocked member downloads</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={unlocked}
          onClick={() => setUnlocked((value) => !value)}
          className={cx("relative h-7 w-12 shrink-0 rounded-full transition", unlocked ? "bg-gold" : "bg-line")}
        >
          <span
            className={cx(
              "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition",
              unlocked && "translate-x-5",
            )}
          />
          <span className="sr-only">Preview unlocked member downloads</span>
        </button>
      </div>

      <div className="relative mt-3">
        <ul className={cx("border border-line bg-panel", unlocked ? "" : "pointer-events-none blur-[2px] select-none")}>
          {VAULT_FILES.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3 last:border-b-0">
              <div>
                <p className="text-sm font-semibold text-foreground">{file.name}</p>
                <p className="text-xs text-muted">
                  {file.tier} · {file.detail}
                </p>
              </div>
              {unlocked ? (
                <a
                  href={file.href}
                  download
                  className="shrink-0 rounded-md bg-gold px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  Download
                </a>
              ) : (
                <span className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs text-muted">Locked</span>
              )}
            </li>
          ))}
        </ul>
        {unlocked ? null : (
          <div className="absolute inset-0 grid place-items-center">
            <p className="rounded-md border border-line bg-background px-4 py-2 text-sm font-semibold text-foreground">
              Members only
            </p>
          </div>
        )}
      </div>

      <section className="mt-8 border border-line bg-panel">
        <div className="border-b border-line px-4 py-4">
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Royalties & Paperwork</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Know the money lanes</h2>
          <p className="mt-2 text-sm leading-6 text-secondary">
            A plain-English map of master vs. composition royalties, writer vs. publisher shares, and why split sheets
            should be locked before release.
          </p>
        </div>
        <div className="divide-y divide-line">
          {ROYALTIES_GUIDE.map((item) => {
            const open = openGuide === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left"
                  aria-expanded={open}
                  onClick={() => setOpenGuide(open ? null : item.id)}
                >
                  <span className="text-sm font-semibold text-foreground">{item.title}</span>
                  <span className="text-gold">{open ? "−" : "+"}</span>
                </button>
                {open ? <p className="px-4 pb-4 text-sm leading-6 text-secondary">{item.body}</p> : null}
              </div>
            );
          })}
        </div>
      </section>

      <Link href="/members" className="mt-6 inline-flex text-sm text-gold hover:underline">
        Back to memberships
      </Link>
    </div>
  );
}

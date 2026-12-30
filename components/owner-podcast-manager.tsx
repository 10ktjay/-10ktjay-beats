"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { money } from "@/lib/format";
import {
  PODCAST_FAQ,
  PODCAST_GROUPS,
  podcastAutoSavingsCents,
  podcastCompareAtCents,
  podcastRevisionsLabel,
  podcastSavingsCents,
  podcastSavingsLabel,
  podcastTurnaroundLabel,
  type PodcastSavingsMode,
  type PodcastSettings,
  type PodcastTier,
} from "@/lib/podcast";
import type { FaqRow } from "@/lib/site-cms";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type Loaded = {
  tiers: PodcastTier[];
  settings: PodcastSettings;
  queueSkipFee: number;
  faq: FaqRow | null;
  canEditFaq: boolean;
};

type FaqDraft = { question: string; answer: string; is_active: boolean };

type SaveResult = { ok?: boolean; error?: string; tier?: PodcastTier; settings?: PodcastSettings; faq?: FaqRow };

const box = "rounded-xl border border-white/10 bg-black/25 p-3 sm:p-4";

async function save(body: Record<string, unknown>): Promise<SaveResult> {
  try {
    const response = await fetch("/api/owner/podcast", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => null)) as SaveResult | null;
    if (!response.ok || !data?.ok) return { ok: false, error: data?.error ?? "Save failed." };
    return data;
  } catch {
    return { ok: false, error: "Could not reach the server." };
  }
}

function useSaver() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  async function run(body: Record<string, unknown>, onSaved: (result: SaveResult) => void) {
    setPending(true);
    setStatus(null);
    const result = await save(body);
    setPending(false);
    if (!result.ok) {
      setStatus({ tone: "error", text: result.error ?? "Save failed." });
      return;
    }
    onSaved(result);
    setStatus({ tone: "ok", text: "Saved. The live site is updated." });
  }
  return { pending, status, run };
}

function SaveRow({ label, pending, status }: { label: string; pending: boolean; status: ReturnType<typeof useSaver>["status"] }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
      {status ? <Banner tone={status.tone}>{status.text}</Banner> : null}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm text-[#F3F4F6]">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[#E11D2E]"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {children}
    </label>
  );
}

export function OwnerPodcastManager({
  canEdit,
  onFaqSaved,
}: {
  canEdit: boolean;
  onFaqSaved?: (faq: FaqRow) => void;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/owner/podcast")
      .then((response) => response.json() as Promise<Partial<Loaded> & { ok?: boolean; error?: string }>)
      .then((result) => {
        if (!active) return;
        if (!result.ok || !result.tiers || !result.settings) {
          setError(result.error ?? "Could not load Podcast Editing.");
          return;
        }
        setData({
          tiers: result.tiers,
          settings: result.settings,
          queueSkipFee: result.queueSkipFee ?? 0,
          faq: result.faq ?? null,
          canEditFaq: Boolean(result.canEditFaq),
        });
      })
      .catch(() => {
        if (active) setError("Could not load Podcast Editing.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-[#D1D5DB]">Loading Podcast Editing…</p>;

  return (
    <div className="space-y-6">
      <p className="text-sm text-[#D1D5DB]">
        Edits here update{" "}
        <a href="/book?tab=podcast" target="_blank" rel="noreferrer" className="font-semibold text-white underline">
          /book?tab=podcast
        </a>
        , the booking form, Stripe checkout, and invoices for new bookings.
      </p>

      <SettingsEditor
        initial={data.settings}
        queueSkipFee={data.queueSkipFee}
        canEdit={canEdit}
      />

      {PODCAST_GROUPS.map((group) => (
        <section key={group.id} className="space-y-2">
          <h3 className="font-display text-base font-semibold text-white">{group.heading}</h3>
          {data.tiers
            .filter((item) => item.group === group.id)
            .map((item) => (
              <TierEditor
                key={item.id}
                saved={item}
                tiers={data.tiers}
                canEdit={canEdit}
                onSaved={(next) =>
                  setData((current) =>
                    current
                      ? { ...current, tiers: current.tiers.map((row) => (row.id === next.id ? next : row)) }
                      : current,
                  )
                }
              />
            ))}
        </section>
      ))}

      {data.canEditFaq ? (
        <FaqEditor initial={data.faq} onSaved={onFaqSaved} />
      ) : (
        <p className="text-sm text-[#D1D5DB]">Editing the Podcast Editing FAQ needs the FAQ permission.</p>
      )}
    </div>
  );
}

function SettingsEditor({
  initial,
  queueSkipFee,
  canEdit,
}: {
  initial: PodcastSettings;
  queueSkipFee: number;
  canEdit: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const { pending, status, run } = useSaver();
  const setItem = (index: number, patch: Partial<PodcastSettings["checklist"][number]>) =>
    setDraft((current) => ({
      ...current,
      checklist: current.checklist.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void run({ settings: draft }, (result) => {
      if (result.settings) setDraft(result.settings);
    });
  }

  return (
    <form onSubmit={onSubmit} className={box}>
      <h3 className="font-display text-base font-semibold text-white">Intro, add-ons &amp; prep checklist</h3>
      <fieldset disabled={!canEdit} className="mt-3 min-w-0 space-y-4">
        <Field label="Section intro" htmlFor="podcast-admin-intro">
          <textarea
            id="podcast-admin-intro"
            rows={2}
            maxLength={500}
            className={inputClass}
            value={draft.intro}
            onChange={(event) => setDraft({ ...draft, intro: event.target.value })}
          />
        </Field>
        <div>
          <div className="flex flex-wrap gap-x-6">
            <Toggle checked={draft.queueSkipEnabled} onChange={(next) => setDraft({ ...draft, queueSkipEnabled: next })}>
              Offer Queue Skip ({money(queueSkipFee)})
            </Toggle>
            <Toggle checked={draft.rushEnabled} onChange={(next) => setDraft({ ...draft, rushEnabled: next })}>
              Offer Rush Turnaround
            </Toggle>
          </div>
          <p className="text-xs leading-5 text-[#D1D5DB]">
            These switch each add-on for every podcast tier. Open a tier below to change it per tier or set its rush
            fee. The Queue Skip price is shared with the other services in Manage Packages.
          </p>
        </div>
        <div className="space-y-3">
          <p className="text-xs font-semibold tracking-wide text-secondary uppercase">Prep checklist</p>
          {draft.checklist.map((item, index) => (
            <div key={index} className="space-y-2 rounded-lg border border-white/10 p-2">
              <div className="flex gap-2">
                <input
                  className={inputClass}
                  aria-label={`Checklist item ${index + 1} label`}
                  placeholder="Label"
                  maxLength={60}
                  value={item.label}
                  onChange={(event) => setItem(index, { label: event.target.value })}
                />
                <button
                  type="button"
                  className={ghostButton}
                  onClick={() => setDraft({ ...draft, checklist: draft.checklist.filter((_, i) => i !== index) })}
                >
                  Remove
                </button>
              </div>
              <textarea
                className={inputClass}
                aria-label={`Checklist item ${index + 1} text`}
                rows={2}
                required
                maxLength={600}
                value={item.text}
                onChange={(event) => setItem(index, { text: event.target.value })}
              />
            </div>
          ))}
          {draft.checklist.length < 10 ? (
            <button
              type="button"
              className={ghostButton}
              onClick={() => setDraft({ ...draft, checklist: [...draft.checklist, { label: "", text: "" }] })}
            >
              Add checklist item
            </button>
          ) : null}
        </div>
        {canEdit ? <SaveRow label="Save intro, add-ons & checklist" pending={pending} status={status} /> : null}
      </fieldset>
    </form>
  );
}

type NumberKey = "price" | "days" | "daysMax" | "revisions" | "rush" | "savingsCustom";
const NUMBER_KEYS: NumberKey[] = ["price", "days", "daysMax", "revisions", "rush", "savingsCustom"];

function numberDrafts(tier: PodcastTier) {
  return Object.fromEntries(NUMBER_KEYS.map((key) => [key, String(tier[key])])) as Record<NumberKey, string>;
}

function TierEditor({
  saved,
  tiers,
  canEdit,
  onSaved,
}: {
  saved: PodcastTier;
  tiers: PodcastTier[];
  canEdit: boolean;
  onSaved: (tier: PodcastTier) => void;
}) {
  const [draft, setDraft] = useState(saved);
  const [numbers, setNumbers] = useState(() => numberDrafts(saved));
  const { pending, status, run } = useSaver();

  const next: PodcastTier = { ...draft };
  for (const key of NUMBER_KEYS) {
    next[key] = numbers[key].trim() === "" ? Number.NaN : Number(numbers[key]);
  }
  if (next.savingsMode !== "custom" && !Number.isFinite(next.savingsCustom)) next.savingsCustom = 0;

  const set = (patch: Partial<PodcastTier>) => setDraft((current) => ({ ...current, ...patch }));
  const savedSavings = podcastSavingsCents(saved, tiers) / 100;
  const autoSavings = podcastAutoSavingsCents({ ...next, price: next.price || 0 }, tiers) / 100;
  const compareAt = podcastCompareAtCents(next, tiers);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void run({ tier: next }, (result) => {
      if (!result.tier) return;
      setDraft(result.tier);
      setNumbers(numberDrafts(result.tier));
      onSaved(result.tier);
    });
  }

  const numberField = (key: NumberKey, label: string, min: number, max: number, step = "1") => (
    <Field label={label} htmlFor={`${saved.id}-${key}`}>
      <input
        id={`${saved.id}-${key}`}
        type="number"
        required
        min={min}
        max={max}
        step={step}
        className={inputClass}
        value={numbers[key]}
        onChange={(event) => setNumbers({ ...numbers, [key]: event.target.value })}
      />
    </Field>
  );

  const summary = [
    money(saved.price),
    podcastTurnaroundLabel(saved),
    podcastRevisionsLabel(saved.revisions),
    saved.rushEnabled ? `rush ${money(saved.rush)}` : "no rush",
    saved.queueSkipEnabled ? "" : "no Queue Skip",
    saved.popular ? "POPULAR" : "",
    savedSavings > 0 ? `SAVE $${podcastSavingsLabel(savedSavings)}` : "",
    saved.active ? "" : "Hidden",
  ].filter(Boolean);

  return (
    <details className={box} data-admin-tier={saved.id}>
      <summary className="cursor-pointer">
        <span className="font-semibold text-[#F3F4F6]">{saved.title}</span>{" "}
        <span className="text-xs text-[#D1D5DB]">{summary.join(" · ")}</span>
      </summary>
      <form onSubmit={onSubmit} className="mt-3">
        <fieldset disabled={!canEdit} className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-x-6">
            <Toggle checked={draft.active} onChange={(active) => set({ active })}>
              Active (visible on /book)
            </Toggle>
            <Toggle checked={draft.popular} onChange={(popular) => set({ popular })}>
              POPULAR badge
            </Toggle>
            <Toggle checked={draft.queueSkipEnabled} onChange={(queueSkipEnabled) => set({ queueSkipEnabled })}>
              Queue Skip available
            </Toggle>
            <Toggle checked={draft.rushEnabled} onChange={(rushEnabled) => set({ rushEnabled })}>
              Rush Turnaround available
            </Toggle>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor={`${saved.id}-title`}>
              <input
                id={`${saved.id}-title`}
                required
                minLength={2}
                maxLength={60}
                className={inputClass}
                value={draft.title}
                onChange={(event) => set({ title: event.target.value })}
              />
            </Field>
            {numberField("price", "Price ($)", 1, 10000, "0.01")}
          </div>
          <Field
            label="Description"
            htmlFor={`${saved.id}-description`}
            hint="One included item per line. The revision count is added automatically."
          >
            <textarea
              id={`${saved.id}-description`}
              rows={4}
              maxLength={800}
              className={inputClass}
              value={draft.description}
              onChange={(event) => set({ description: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {numberField("days", "Turnaround min (days)", 1, 90)}
            {numberField("daysMax", "Turnaround max (days)", 1, 90)}
            {numberField("revisions", "Revisions", 0, 20)}
            {numberField("rush", "Rush fee ($)", 0, 5000, "0.01")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="SAVE $X badge"
              htmlFor={`${saved.id}-savings`}
              hint={
                compareAt != null
                  ? `Video + audio separately cost ${money(compareAt / 100)}. Actual savings at this price: ${money(autoSavings)}.`
                  : undefined
              }
            >
              <select
                id={`${saved.id}-savings`}
                className={inputClass}
                value={draft.savingsMode}
                onChange={(event) => set({ savingsMode: event.target.value as PodcastSavingsMode })}
              >
                {saved.group === "bundle" ? (
                  <option value="auto">Automatic from prices (SAVE ${podcastSavingsLabel(autoSavings)})</option>
                ) : null}
                <option value="custom">Custom amount</option>
                <option value="off">Hidden</option>
              </select>
            </Field>
            {draft.savingsMode === "custom" ? numberField("savingsCustom", "SAVE amount ($)", 0.01, 10000, "0.01") : null}
          </div>
          {canEdit ? <SaveRow label="Save tier" pending={pending} status={status} /> : null}
        </fieldset>
      </form>
    </details>
  );
}

function FaqEditor({ initial, onSaved }: { initial: FaqRow | null; onSaved?: (faq: FaqRow) => void }) {
  const [exists, setExists] = useState(Boolean(initial));
  const [draft, setDraft] = useState<FaqDraft>({
    question: initial?.question ?? PODCAST_FAQ.question,
    answer: initial?.answer ?? PODCAST_FAQ.answer,
    is_active: initial?.is_active ?? true,
  });
  const { pending, status, run } = useSaver();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void run({ faq: draft }, (result) => {
      if (!result.faq) return;
      setExists(true);
      onSaved?.(result.faq);
      setDraft({ question: result.faq.question, answer: result.faq.answer, is_active: result.faq.is_active });
    });
  }

  return (
    <form onSubmit={onSubmit} className={`${box} space-y-3`}>
      <h3 className="font-display text-base font-semibold text-white">FAQ entry</h3>
      <p className="text-xs leading-5 text-[#D1D5DB]">
        {exists
          ? "This is the same entry shown in FAQ Manager. Update any prices in this text when you change them above."
          : "The Podcast Editing FAQ is missing. Saving adds it back."}
      </p>
      <Field label="Question" htmlFor="podcast-admin-faq-q">
        <input
          id="podcast-admin-faq-q"
          required
          minLength={3}
          maxLength={200}
          className={inputClass}
          value={draft.question}
          onChange={(event) => setDraft({ ...draft, question: event.target.value })}
        />
      </Field>
      <Field label="Answer" htmlFor="podcast-admin-faq-a">
        <textarea
          id="podcast-admin-faq-a"
          required
          minLength={3}
          maxLength={2000}
          rows={5}
          className={inputClass}
          value={draft.answer}
          onChange={(event) => setDraft({ ...draft, answer: event.target.value })}
        />
      </Field>
      <Toggle checked={draft.is_active} onChange={(is_active) => setDraft({ ...draft, is_active })}>
        Visible on the site
      </Toggle>
      <SaveRow label="Save FAQ" pending={pending} status={status} />
    </form>
  );
}

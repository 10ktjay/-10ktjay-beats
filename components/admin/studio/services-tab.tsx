"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { cx, money } from "@/lib/format";
import { podcastGroupFromId } from "@/lib/podcast";
import { studioFetch } from "@/lib/studio/client";
import type { AdminService } from "@/lib/studio/types";
import { OwnerPodcastManager } from "@/components/owner-podcast-manager";
import { PromoBadge, SaveBadge } from "@/components/studio/shared";
import { PopularBadge } from "@/components/ui";
import {
  ADMIN_LINKS,
  AdminLink,
  Check,
  Grid,
  Loading,
  MoneyInput,
  muted,
  Notice,
  numText,
  parseAmount,
  parseWhole,
  peekAmount,
  Pill,
  requireAmount,
  same,
  SaveRow,
  Section,
  SelectInput,
  smallButton,
  TextArea,
  TextInput,
  useAction,
  useResource,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

export const SERVICES_URL = "/api/admin/studio/services";
export type ServicesData = { services: AdminService[] };

/** The services PATCH replaces every field, so always send the whole record. */
export function patchService(service: AdminService) {
  const { id, title, description, price, salePrice, saveBadge, popular, promoBadge, days, daysMax, turnaroundLabel, revisionsLabel, rush, visible } = service;
  return studioFetch<ServicesData>(SERVICES_URL, {
    method: "PATCH",
    body: { id, title, description, price, salePrice, saveBadge, popular, promoBadge, days, daysMax, turnaroundLabel, revisionsLabel, rush, visible },
  });
}

export function PriceTag({ price, salePrice }: { price: number; salePrice: number | null }) {
  if (salePrice == null || salePrice >= price) return <span className="font-semibold text-white tabular-nums">{money(price)}</span>;
  return (
    <span className="tabular-nums">
      <span className="font-semibold text-white">{money(salePrice)}</span> <s className="text-xs text-[#A1A1AA]">{money(price)}</s>
    </span>
  );
}

/** Existing Podcast Editing editor, loaded only when opened. */
export function PodcastEditorEmbed({ title, description, canEdit, navigate, onClose }: { title: string; description: ReactNode; canEdit: boolean; navigate: (href: string) => void; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Section
      title={title}
      description={description}
      actions={
        <>
          <button
            type="button"
            className={smallButton}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => {
              if (open) onClose?.();
              setOpen(!open);
            }}
          >
            {open ? "Close editor" : "Open editor here"}
          </button>
          <AdminLink href={ADMIN_LINKS.podcast} navigate={navigate}>
            Open in Command Center
          </AdminLink>
        </>
      }
    >
      <div id={id} hidden={!open}>
        {open ? <OwnerPodcastManager canEdit={canEdit} /> : null}
      </div>
    </Section>
  );
}

export function ServicesTab({ has, navigate }: StudioTabProps) {
  const canEdit = has("pricing_edit");
  const { data, error, reload, setData } = useResource<ServicesData>(SERVICES_URL);
  const [openId, setOpenId] = useState<string | null>(null);

  if (!data) return <Loading error={error} label="services" onRetry={() => void reload()} />;
  const groups = [...new Set(data.services.map((s) => s.group))];

  return (
    <div className="space-y-5">
      {!canEdit ? <Notice>You have view-only access to pricing. Ask the owner for pricing edit permission to make changes.</Notice> : null}
      <PodcastEditorEmbed
        title="Podcast Editing editor"
        description="Numeric revision counts and per-tier add-on toggles for podcast tiers live in the existing Podcast Editing editor."
        canEdit={canEdit}
        navigate={navigate}
        onClose={() => void reload()}
      />
      {!groups.length ? <p className={muted}>No services found.</p> : null}
      {groups.map((group) => {
        const items = data.services.filter((s) => s.group === group);
        return (
          <Section key={group} title={`${group} (${items.length})`}>
            <ul className="space-y-2">
              {items.map((s) => (
                <ServiceRow key={s.id} service={s} canEdit={canEdit} open={openId === s.id} onToggle={() => setOpenId(openId === s.id ? null : s.id)} onSaved={setData} />
              ))}
            </ul>
          </Section>
        );
      })}
    </div>
  );
}

function ServiceRow({ service: s, canEdit, open, onToggle, onSaved }: { service: AdminService; canEdit: boolean; open: boolean; onToggle: () => void; onSaved: (d: ServicesData) => void }) {
  const id = useId();
  const meta = [s.turnaroundLabel || s.turnaroundDefault, s.revisionsLabel || s.revisionsDefault, s.rush > 0 ? `Rush +${money(s.rush)}` : ""].filter(Boolean).join(" · ");
  return (
    <li className={cx("min-w-0 rounded-xl border bg-black/25", open ? "border-[#E11D2E]/50" : "border-white/[0.08]")}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 p-3 text-left sm:p-4">
        <span className="block min-w-0 flex-1 basis-52">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold break-words text-white">{s.title}</span>
            {s.popular ? <PopularBadge /> : null}
            <SaveBadge amount={s.saveBadge} />
            <PromoBadge label={s.promoBadge} />
            {!s.visible ? <Pill>Hidden</Pill> : null}
          </span>
          <span className="mt-0.5 block text-xs break-words text-[#A1A1AA]">{meta}</span>
        </span>
        <span className="flex items-center gap-3 text-sm">
          <PriceTag price={s.price} salePrice={s.salePrice} />
          <span className="text-xs font-semibold text-[#FF8FA3]">{open ? "Close" : canEdit ? "Edit" : "View"}</span>
        </span>
      </button>
      <div id={id} hidden={!open} className="border-t border-white/10 p-3 sm:p-4">
        {open ? <ServiceEditor service={s} canEdit={canEdit} onSaved={onSaved} /> : null}
      </div>
    </li>
  );
}

type SaveMode = "auto" | "custom" | "hidden";

function toDraft(s: AdminService) {
  const mode: SaveMode = s.saveBadge == null ? "auto" : s.saveBadge > 0 ? "custom" : "hidden";
  return {
    title: s.title,
    description: s.description,
    price: numText(s.price),
    salePrice: numText(s.salePrice),
    mode,
    save: mode === "custom" ? numText(s.saveBadge) : "",
    popular: s.popular,
    promoBadge: s.promoBadge,
    days: numText(s.days),
    daysMax: numText(s.daysMax),
    turnaroundLabel: s.turnaroundLabel,
    revisionsLabel: s.revisionsLabel,
    rush: numText(s.rush),
    visible: s.visible,
  };
}

function ServiceEditor({ service: s, canEdit, onSaved }: { service: AdminService; canEdit: boolean; onSaved: (d: ServicesData) => void }) {
  const saved = toDraft(s);
  const [edits, setEdits] = useState<Partial<typeof saved>>({});
  const d = { ...saved, ...edits };
  const action = useAction();
  const set = (patch: Partial<typeof saved>) => setEdits((e) => ({ ...e, ...patch }));
  const podcast = s.kind === "podcast";
  const bundle = podcastGroupFromId(s.id) === "bundle";
  const autoAllowed = !podcast || bundle;
  const maxMoney = podcast ? 10000 : 100000;
  const [minDays, maxDays] = podcast ? [1, 90] : [0, 365];

  const saveHint =
    d.mode === "hidden"
      ? "No SAVE badge is shown."
      : d.mode === "custom"
        ? "Shows the fixed dollar amount you enter."
        : podcast
          ? "Compares the bundle with buying audio and video separately."
          : "Calculated from the sale discount or bundle savings.";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    void action.run(async () => {
      const title = d.title.trim();
      if (title.length < 2) throw new Error("Title needs at least 2 characters.");
      const price = requireAmount(d.price, "Price", maxMoney);
      if (podcast && price < 1) throw new Error("Podcast price must be at least $1.");
      const salePrice = parseAmount(d.salePrice, "Sale price", maxMoney);
      if (salePrice != null && salePrice >= price) throw new Error("Sale price must be lower than the regular price.");
      if (podcast && salePrice != null && salePrice < 1) throw new Error("Podcast sale price must be at least $1.");
      let saveBadge: number | null = d.mode === "hidden" ? 0 : null;
      if (d.mode === "custom") {
        saveBadge = requireAmount(d.save, "SAVE amount", maxMoney);
        if (saveBadge <= 0) throw new Error("Enter a SAVE amount above $0, or choose Hidden.");
      }
      const days = parseWhole(d.days, "Turnaround days", minDays, maxDays);
      const daysMax = d.daysMax.trim() ? parseWhole(d.daysMax, "Maximum days", days, maxDays) : null;
      const result = await patchService({
        ...s,
        title,
        description: d.description.trim(),
        price,
        salePrice,
        saveBadge,
        popular: d.popular,
        promoBadge: d.promoBadge.trim(),
        days,
        daysMax,
        turnaroundLabel: d.turnaroundLabel.trim(),
        revisionsLabel: d.revisionsLabel.trim(),
        rush: parseAmount(d.rush, "Rush fee", podcast ? 5000 : 100000) ?? 0,
        visible: d.visible,
      });
      onSaved(result);
      setEdits({});
      return "Saved. The live site is updated.";
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {s.id === "queue-skip" ? (
        <Notice>This price is also the Queue Skip add-on price. The add-on&apos;s title, badges, and visibility are set in the Add-ons tab.</Notice>
      ) : null}
      <fieldset disabled={!canEdit} className="space-y-4">
        <TextInput label="Title" required maxLength={podcast ? 60 : 120} value={d.title} onChange={(title) => set({ title })} />
        <TextArea
          label="Description"
          rows={podcast ? 5 : 3}
          maxLength={800}
          hint={podcast ? "One feature per line." : undefined}
          value={d.description}
          onChange={(description) => set({ description })}
        />
        <Grid cols={3}>
          <MoneyInput label="Price ($)" required max={maxMoney} value={d.price} onChange={(price) => set({ price })} />
          <MoneyInput
            label="Sale price ($)"
            max={maxMoney}
            placeholder="None"
            hint={podcast ? "Blank means no sale." : "Overrides Master Sale. Leave blank to follow Master Sale."}
            value={d.salePrice}
            onChange={(salePrice) => set({ salePrice })}
          />
          <MoneyInput
            label="Rush fee ($)"
            max={podcast ? 5000 : 100000}
            hint={podcast ? "0 turns Rush off. If Rush was switched off in the Podcast Editing editor, turn it back on there." : "0 means no rush fee. A global Rush price in Add-ons overrides any fee above $0."}
            value={d.rush}
            onChange={(rush) => set({ rush })}
          />
        </Grid>
        <Grid cols={3}>
          <SelectInput
            label="SAVE badge"
            value={d.mode}
            hint={autoAllowed ? saveHint : `${saveHint} Automatic savings only apply to podcast bundles.`}
            onChange={(mode) => set({ mode: mode as SaveMode })}
            options={[
              { value: "auto", label: "Auto", disabled: !autoAllowed },
              { value: "custom", label: "Custom amount" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
          {d.mode === "custom" ? (
            <MoneyInput label="SAVE amount ($)" max={maxMoney} value={d.save} onChange={(save) => set({ save })} hint={peekAmount(d.save) ? <SaveBadge amount={peekAmount(d.save)} /> : undefined} />
          ) : null}
          <TextInput label="PROMO badge text" maxLength={30} placeholder="e.g. Limited offer" value={d.promoBadge} onChange={(promoBadge) => set({ promoBadge })} />
        </Grid>
        <Grid cols={3}>
          <TextInput label="Turnaround days" type="number" min={minDays} max={maxDays} step={1} value={d.days} onChange={(days) => set({ days })} />
          <TextInput label="Maximum days (optional)" type="number" min={minDays} max={maxDays} step={1} value={d.daysMax} onChange={(daysMax) => set({ daysMax })} />
          <TextInput
            label="Turnaround label (optional)"
            maxLength={80}
            placeholder={s.turnaroundDefault}
            hint="Blank uses the label built from the days."
            value={d.turnaroundLabel}
            onChange={(turnaroundLabel) => set({ turnaroundLabel })}
          />
        </Grid>
        <TextInput
          label="Revisions label"
          maxLength={80}
          placeholder={s.revisionsDefault || "e.g. 2 revisions"}
          hint="Blank uses the default. The highest number in the label sets how many revision rounds are included."
          value={d.revisionsLabel}
          onChange={(revisionsLabel) => set({ revisionsLabel })}
        />
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <Check label="POPULAR badge" checked={d.popular} onChange={(popular) => set({ popular })} />
          <Check label="Visible to clients" checked={d.visible} onChange={(visible) => set({ visible })} />
        </div>
      </fieldset>
      {canEdit ? (
        <SaveRow action={action} label="Save service" disabled={same(d, saved)}>
          {!same(d, saved) ? (
            <button type="button" className={smallButton} onClick={() => setEdits({})}>
              Discard
            </button>
          ) : null}
        </SaveRow>
      ) : null}
    </form>
  );
}

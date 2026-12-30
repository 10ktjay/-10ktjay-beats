"use client";

import { useRef, useState, type FormEvent } from "react";
import { money } from "@/lib/format";
import { ADDON_IDS, addonPrice, DEFAULT_STUDIO_CONFIG, RUSH_DISPLAY_DEFAULT, type AddonConfig, type AddonId, type StudioConfig } from "@/lib/studio/config";
import type { AdminService } from "@/lib/studio/types";
import { AddonBadges } from "@/components/studio/shared";
import { patchService, PriceTag, SERVICES_URL, type ServicesData } from "@/components/admin/studio/services-tab";
import {
  Check,
  Grid,
  Loading,
  MoneyInput,
  Notice,
  numText,
  parseAmount,
  peekAmount,
  Pill,
  requireAmount,
  same,
  SaveRow,
  Section,
  smallButton,
  TextArea,
  TextInput,
  useAction,
  useResource,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

type Addons = StudioConfig["addons"];

const ABOUT: Record<AddonId, string> = {
  "ai-master": "Instant AI Master. Hiding it removes the tab from the booking page.",
  "queue-skip": "Front-of-line intake. The price is shared with the Queue Skip service.",
  rush: "Faster delivery. Leave the price blank to keep each tier's own rush fee.",
  "extra-revision": "Charged for each revision beyond what a package includes.",
  "album-extra-track": "Charged per additional track beyond the 10 tracks included in the 10-Track Album Mix & Master package.",
};

export function AddonsTab({ config, canEdit, saveConfig }: StudioTabProps) {
  const services = useResource<ServicesData>(SERVICES_URL);
  const latest = useRef<Addons | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const addons = config.addons;
  if (!addons) return null;
  const editable = canEdit("addons");
  const skip = services.data?.services.find((s) => s.id === "queue-skip") ?? null;

  // Saves run one at a time so two cards cannot overwrite each other.
  function save(id: AddonId, next: AddonConfig) {
    const job = queue.current.then(async () => {
      const result = await saveConfig({ addons: { ...(latest.current ?? addons!), [id]: next } });
      latest.current = result.addons ?? null;
    });
    queue.current = job.catch(() => undefined);
    return job;
  }

  return (
    <div className="space-y-5">
      {!editable ? <Notice>You have view-only access to pricing. Ask the owner for pricing edit permission to make changes.</Notice> : null}
      <Notice>SAVE badge: leave it blank to calculate savings automatically, or enter 0 to hide it.</Notice>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        {ADDON_IDS.map((id) => (
          <AddonEditor
            key={id}
            id={id}
            addon={addons[id]}
            editable={editable}
            service={id === "queue-skip" ? skip : null}
            serviceState={id === "queue-skip" ? (services.data ? (skip ? "ready" : "missing") : "loading") : "none"}
            serviceError={services.error}
            reloadServices={() => void services.reload()}
            onSave={(next) => save(id, next)}
            onServices={services.setData}
          />
        ))}
      </div>
    </div>
  );
}

function toDraft(id: AddonId, a: AddonConfig, service: AdminService | null) {
  const priced = id === "queue-skip" ? service : a;
  return {
    title: a.title,
    description: a.description,
    price: numText(priced?.price),
    salePrice: numText(priced?.salePrice),
    saveBadge: numText(a.saveBadge),
    popular: a.popular,
    promoBadge: a.promoBadge,
    turnaround: a.turnaround,
    revisions: a.revisions,
    visible: a.visible,
  };
}

function AddonEditor({
  id,
  addon,
  editable,
  service,
  serviceState,
  serviceError,
  reloadServices,
  onSave,
  onServices,
}: {
  id: AddonId;
  addon: AddonConfig;
  editable: boolean;
  service: AdminService | null;
  serviceState: "none" | "loading" | "missing" | "ready";
  serviceError: string;
  reloadServices: () => void;
  onSave: (next: AddonConfig) => Promise<void>;
  onServices: (d: ServicesData) => void;
}) {
  const saved = toDraft(id, addon, service);
  const [edits, setEdits] = useState<Partial<typeof saved>>({});
  const d = { ...saved, ...edits };
  const action = useAction();
  const set = (patch: Partial<typeof saved>) => setEdits((e) => ({ ...e, ...patch }));
  const dirty = !same(d, saved);
  const rush = id === "rush";
  const skip = id === "queue-skip";
  const priceReady = !skip || service != null;
  const name = DEFAULT_STUDIO_CONFIG.addons[id].title;

  const preview: AddonConfig = { ...addon, ...d, price: peekAmount(d.price), salePrice: peekAmount(d.salePrice), saveBadge: peekAmount(d.saveBadge) };
  const regular = preview.price ?? (rush ? RUSH_DISPLAY_DEFAULT : 0);
  const current = addonPrice(preview, regular);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!editable) return;
    void action.run(async () => {
      const title = d.title.trim();
      if (!title) throw new Error("Enter a title.");
      const price = rush || !priceReady ? parseAmount(d.price, "Price") : requireAmount(d.price, "Price");
      const salePrice = parseAmount(d.salePrice, "Sale price");
      const saveBadge = parseAmount(d.saveBadge, "SAVE badge");
      if (id === "ai-master" && (price ?? 0) < 1) throw new Error("Instant AI Master must cost at least $1.");
      if (id === "ai-master" && salePrice != null && salePrice < 1) throw new Error("Instant AI Master sale price must be at least $1.");
      if (rush && price === 0) throw new Error("Enter a rush price above $0, or leave it blank to use each tier's fee.");
      if (rush && salePrice === 0) throw new Error("Enter a rush sale price above $0, or leave it blank.");
      if (price != null && salePrice != null && salePrice >= price) throw new Error("Sale price must be lower than the regular price.");

      if (service && price != null && (price !== service.price || salePrice !== service.salePrice)) {
        onServices(await patchService({ ...service, price, salePrice }));
      }
      const next: AddonConfig = {
        title,
        description: d.description.trim(),
        price: skip ? addon.price : price,
        salePrice: skip ? addon.salePrice : salePrice,
        saveBadge,
        popular: d.popular,
        promoBadge: d.promoBadge.trim(),
        turnaround: d.turnaround.trim(),
        revisions: d.revisions.trim(),
        visible: d.visible,
      };
      if (!same(next, addon)) await onSave(next);
      setEdits({});
      return `${title} saved.`;
    });
  }

  return (
    <Section title={name} description={ABOUT[id]} actions={d.visible ? undefined : <Pill>Hidden</Pill>}>
      <div className="text-sm">
        {preview.price != null ? (
          <PriceTag price={preview.price} salePrice={current < preview.price ? current : null} />
        ) : rush ? (
          <span className="font-semibold text-white">{preview.salePrice ? `Up to ${money(preview.salePrice)} per tier` : "Each tier's own fee"}</span>
        ) : null}
        <AddonBadges addon={preview} regular={regular} current={current} />
      </div>
      <form onSubmit={submit} noValidate className="space-y-4">
        {serviceState === "loading" ? <Loading error={serviceError} label="Queue Skip price" onRetry={reloadServices} /> : null}
        {serviceState === "missing" ? <Notice tone="warn">The Queue Skip service was not found, so its price cannot be edited here.</Notice> : null}
        <fieldset disabled={!editable} className="space-y-4">
          <TextInput label="Title" required maxLength={80} value={d.title} onChange={(title) => set({ title })} />
          <TextArea label="Description" maxLength={600} value={d.description} onChange={(description) => set({ description })} />
          {priceReady ? (
            <Grid>
              <MoneyInput
                label="Price ($)"
                required={!rush}
                placeholder={rush ? "Per tier" : undefined}
                hint={rush ? "Blank uses each tier's own fee. A price here replaces the fee on every tier that offers rush." : undefined}
                value={d.price}
                onChange={(price) => set({ price })}
              />
              <MoneyInput
                label="Sale price ($)"
                placeholder="None"
                hint={rush ? "Applies to tiers whose rush fee is higher." : skip ? "Overrides Master Sale." : undefined}
                value={d.salePrice}
                onChange={(salePrice) => set({ salePrice })}
              />
            </Grid>
          ) : null}
          <Grid>
            <MoneyInput label="SAVE badge ($)" placeholder="Auto" hint="Blank = auto, 0 = hidden." value={d.saveBadge} onChange={(saveBadge) => set({ saveBadge })} />
            <TextInput label="PROMO badge text" maxLength={30} placeholder="e.g. Limited offer" value={d.promoBadge} onChange={(promoBadge) => set({ promoBadge })} />
            <TextInput label="Turnaround" maxLength={80} placeholder="Optional" value={d.turnaround} onChange={(turnaround) => set({ turnaround })} />
            <TextInput label="Revisions" maxLength={80} placeholder="Optional" value={d.revisions} onChange={(revisions) => set({ revisions })} />
          </Grid>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Check label="POPULAR badge" checked={d.popular} onChange={(popular) => set({ popular })} />
            <Check label="Visible to clients" checked={d.visible} onChange={(visible) => set({ visible })} />
          </div>
        </fieldset>
        {editable ? (
          <SaveRow action={action} label={`Save ${name}`} disabled={!dirty}>
            {dirty ? (
              <button type="button" className={smallButton} onClick={() => setEdits({})}>
                Discard
              </button>
            ) : null}
          </SaveRow>
        ) : null}
      </form>
    </Section>
  );
}

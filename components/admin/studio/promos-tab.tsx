"use client";

import { useRef, useState, type FormEvent } from "react";
import { cx, money } from "@/lib/format";
import { normalizePromoCode } from "@/lib/promo";
import { SALE_CATEGORIES, type PromoRow } from "@/lib/site-cms";
import { studioFetch } from "@/lib/studio/client";
import { calloutLive, safeLink, type PromoCallout } from "@/lib/studio/config";
import {
  ADMIN_LINKS,
  AdminLink,
  Check,
  expiryFromInput,
  Grid,
  inset,
  muted,
  Notice,
  numText,
  parseWhole,
  Pill,
  requireAmount,
  same,
  SaveRow,
  Section,
  SelectInput,
  smallButton,
  stamp,
  StatusLine,
  TextArea,
  TextInput,
  toLocalInput,
  useAction,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

type AppliesTo = PromoRow["applies_to"];
type Mode = "percent" | "amount" | "custom";

export function PromosTab({
  config,
  canEdit,
  has,
  saveConfig,
  navigate,
  promos,
  setPromos,
  now,
}: StudioTabProps & { promos: PromoRow[]; setPromos: (update: (rows: PromoRow[]) => PromoRow[]) => void; now: number }) {
  const pricing = has("pricing_view") || has("pricing_edit");
  const codes = has("promos_orders");
  const allowAll = config.allowAllCategoryPromos === true;

  return (
    <div className="space-y-5">
      <Notice>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64">
            Promo discounts apply to the base package price only. Add-ons are charged at full price. The discounted total is what Stripe charges.
          </p>
          <div className="flex flex-wrap gap-2">
            {pricing ? (
              <AdminLink href={ADMIN_LINKS.masterSale} navigate={navigate}>
                Open Master Sale
              </AdminLink>
            ) : null}
            {codes ? (
              <AdminLink href={ADMIN_LINKS.promos} navigate={navigate}>
                All promos in Command Center
              </AdminLink>
            ) : null}
          </div>
        </div>
        {!pricing ? <p className="mt-2 text-xs text-[#A1A1AA]">Store-wide sales are managed in Master Sale, which needs pricing access.</p> : null}
      </Notice>

      {canEdit("allowAllCategoryPromos") ? <AllowAll enabled={allowAll} save={(v) => saveConfig({ allowAllCategoryPromos: v })} /> : null}
      {codes ? <PromoCodes promos={promos} setPromos={setPromos} allowAll={allowAll} now={now} /> : null}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        {canEdit("announcement") && config.announcement ? (
          <CalloutEditor
            title="Announcement banner"
            description="A dismissible bar across the top of the site."
            saved={config.announcement}
            now={now}
            save={(announcement) => saveConfig({ announcement })}
          />
        ) : null}
        {canEdit("heroCallout") && config.heroCallout ? (
          <CalloutEditor
            title="Hero promo callout"
            description="A highlighted promo in the homepage hero and on the booking page."
            saved={config.heroCallout}
            now={now}
            save={(heroCallout) => saveConfig({ heroCallout })}
          />
        ) : null}
      </div>
    </div>
  );
}

function AllowAll({ enabled, save }: { enabled: boolean; save: (v: boolean) => Promise<unknown> }) {
  const action = useAction();
  return (
    <Section title="Store-wide codes">
      <Check
        label="Accept store-wide promo codes on studio bookings"
        hint="Codes scoped to Packages always work. Turn this on to also accept codes that apply to all categories."
        checked={enabled}
        disabled={action.busy}
        onChange={(v) =>
          void action.run(async () => {
            await save(v);
            return v ? "Store-wide codes now work on bookings." : "Only Packages codes work on bookings.";
          })
        }
      />
      <StatusLine status={action.status} />
    </Section>
  );
}

function modeOf(p: PromoRow): Mode {
  if (p.discount_type === "custom") return "custom";
  return !(p.percent_off && p.percent_off > 0) && p.amount_off && p.amount_off > 0 ? "amount" : "percent";
}

function discountText(p: PromoRow) {
  const mode = modeOf(p);
  if (mode === "custom") return p.custom_price ? `Fixed price ${money(p.custom_price)}` : "Free";
  return mode === "amount" ? `${money(p.amount_off ?? 0)} off` : `${p.percent_off ?? 0}% off`;
}

const scopeText = (list: AppliesTo) => (list.includes("all") ? "All categories" : list.map((c) => SALE_CATEGORIES.find((s) => s.id === c)?.label ?? c).join(", "));

function PromoCodes({ promos, setPromos, allowAll, now }: { promos: PromoRow[]; setPromos: (update: (rows: PromoRow[]) => PromoRow[]) => void; allowAll: boolean; now: number }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [done, setDone] = useState("");
  const action = useAction();
  const formRef = useRef<HTMLDivElement | null>(null);
  const relevant = (p: PromoRow) => p.applies_to.includes("packages") || p.applies_to.includes("all");
  const rows = showAll ? promos : promos.filter(relevant);
  const current = promos.find((p) => p.id === editing) ?? null;

  function open(id: string | null) {
    setEditing(id);
    setDone("");
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  const upsert = (promo: PromoRow) => setPromos((list) => (list.some((p) => p.id === promo.id) ? list.map((p) => (p.id === promo.id ? promo : p)) : [promo, ...list]));

  return (
    <Section
      title="Promo codes"
      description="New codes apply to Packages by default."
      actions={
        <>
          <button type="button" className={smallButton} aria-pressed={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show booking codes" : `Show all codes (${promos.length})`}
          </button>
          <button type="button" className={smallButton} onClick={() => open("new")}>
            New promo code
          </button>
        </>
      }
    >
      <div ref={formRef} hidden={!editing}>
        {editing ? (
          <PromoForm
            key={editing}
            promo={current}
            promos={promos}
            onCancel={() => setEditing(null)}
            onSaved={(promo) => {
              upsert(promo);
              if (!relevant(promo)) setShowAll(true);
              setEditing(null);
              setDone(`${promo.code} saved.`);
            }}
          />
        ) : null}
      </div>
      <StatusLine status={action.status ?? (done ? { tone: "ok", text: done } : null)} />
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((p) => {
            const expired = Boolean(p.expires_at && Date.parse(p.expires_at) <= now);
            const maxed = Boolean(p.max_uses && p.uses_count >= p.max_uses);
            const usable = p.applies_to.includes("packages") || (allowAll && p.applies_to.includes("all"));
            return (
              <li key={p.id} className={cx(inset, "flex flex-wrap items-center justify-between gap-3")}>
                <div className="min-w-0 flex-1 basis-60">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold break-all text-white">{p.code}</span>
                    <span className="text-sm text-[#D4D4D8]">{discountText(p)}</span>
                    {!p.is_active ? <Pill>Off</Pill> : expired ? <Pill tone="warn">Expired</Pill> : maxed ? <Pill tone="warn">Used up</Pill> : <Pill tone="ok">Active</Pill>}
                    {!usable ? <Pill>Not valid on bookings</Pill> : null}
                  </div>
                  <p className="mt-1 text-xs leading-5 break-words text-[#A1A1AA]">
                    {[
                      p.label && p.label !== p.code ? p.label : "",
                      scopeText(p.applies_to),
                      `${p.uses_count}${p.max_uses ? ` of ${p.max_uses}` : ""} used`,
                      p.expires_at ? `Expires ${stamp(p.expires_at)}` : "No expiry",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallButton} aria-label={`Edit ${p.code}`} onClick={() => open(p.id)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className={smallButton}
                    disabled={action.busy}
                    aria-label={`${p.is_active ? "Turn off" : "Turn on"} ${p.code}`}
                    onClick={() => {
                      setDone("");
                      void action.run(async () => {
                        const { promo } = await studioFetch<{ promo: PromoRow }>(`/api/owner/promos/${encodeURIComponent(p.id)}`, {
                          method: "PATCH",
                          body: { is_active: !p.is_active },
                        });
                        upsert(promo);
                        return `${promo.code} is ${promo.is_active ? "on" : "off"}.`;
                      });
                    }}
                  >
                    {p.is_active ? "Turn off" : "Turn on"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={muted}>No promo codes for bookings yet.</p>
      )}
    </Section>
  );
}

function PromoForm({ promo, promos, onSaved, onCancel }: { promo: PromoRow | null; promos: PromoRow[]; onSaved: (p: PromoRow) => void; onCancel: () => void }) {
  const [d, setD] = useState(() => {
    const mode = promo ? modeOf(promo) : "percent";
    return {
      code: promo?.code ?? "",
      label: promo && promo.label !== promo.code ? promo.label : "",
      mode,
      value: promo ? numText(mode === "custom" ? promo.custom_price : mode === "amount" ? promo.amount_off : promo.percent_off) : "",
      appliesTo: (promo?.applies_to ?? ["packages"]) as AppliesTo,
      expires: toLocalInput(promo?.expires_at),
      maxUses: numText(promo?.max_uses),
      active: promo?.is_active ?? true,
    };
  });
  const action = useAction();
  const set = (patch: Partial<typeof d>) => setD((prev) => ({ ...prev, ...patch }));

  function toggleScope(scope: AppliesTo[number], on: boolean) {
    if (scope === "all") return set({ appliesTo: on ? ["all"] : ["packages"] });
    const rest = d.appliesTo.filter((c) => c !== "all" && c !== scope);
    set({ appliesTo: on ? [...rest, scope] : rest });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      const code = normalizePromoCode(d.code);
      if (code.length < 2) throw new Error("Enter a promo code with at least 2 characters.");
      // POST upserts by code, so a duplicate would silently replace the existing one.
      if (promos.some((p) => p.code === code && p.id !== promo?.id)) throw new Error(`${code} already exists. Edit that code instead.`);
      const value = requireAmount(d.value, d.mode === "percent" ? "Percent off" : d.mode === "amount" ? "Amount off" : "Fixed price", d.mode === "percent" ? 100 : 100000);
      if (d.mode !== "custom" && value <= 0) throw new Error("Enter a discount above 0.");
      if (!d.appliesTo.length) throw new Error("Choose at least one category.");
      const body = {
        code,
        label: d.label.trim() || code,
        discount_type: d.mode === "custom" ? "custom" : "percent",
        percent_off: d.mode === "percent" ? value : null,
        amount_off: d.mode === "amount" ? value : null,
        ...(d.mode === "custom" ? { custom_price: value } : {}),
        applies_to: d.appliesTo,
        expires_at: expiryFromInput(d.expires, promo?.expires_at) || null,
        max_uses: d.maxUses.trim() ? parseWhole(d.maxUses, "Max uses", 1, 1000000) : null,
        is_active: d.active,
      };
      const result = promo
        ? await studioFetch<{ promo: PromoRow }>(`/api/owner/promos/${encodeURIComponent(promo.id)}`, { method: "PATCH", body })
        : await studioFetch<{ promo: PromoRow }>("/api/owner/promos", { body });
      onSaved(result.promo);
    });
  }

  return (
    <form onSubmit={submit} noValidate className={cx(inset, "space-y-4 border-[#E11D2E]/40")}>
      <h4 className="text-sm font-semibold break-words text-white">{promo ? `Edit ${promo.code}` : "New promo code"}</h4>
      <Grid cols={4}>
        <TextInput label="Code" required maxLength={40} placeholder="STUDIO20" value={d.code} onChange={(code) => set({ code: code.toUpperCase() })} />
        <TextInput label="Internal label (optional)" maxLength={100} value={d.label} onChange={(label) => set({ label })} />
        <SelectInput
          label="Discount type"
          value={d.mode}
          onChange={(mode) => set({ mode: mode as Mode, value: "" })}
          options={[
            { value: "percent", label: "Percent off" },
            { value: "amount", label: "Dollars off" },
            { value: "custom", label: "Fixed package price" },
          ]}
        />
        <TextInput
          label={d.mode === "percent" ? "Percent off (%)" : d.mode === "amount" ? "Amount off ($)" : "Fixed price ($)"}
          type="number"
          min={0}
          max={d.mode === "percent" ? 100 : 100000}
          step="0.01"
          required
          hint={d.mode === "custom" ? "0 makes the base package free." : undefined}
          value={d.value}
          onChange={(value) => set({ value })}
        />
        <TextInput label="Expires (ET, optional)" type="datetime-local" value={d.expires} onChange={(expires) => set({ expires })} />
        <TextInput label="Max uses (optional)" type="number" min={1} step={1} placeholder="Unlimited" value={d.maxUses} onChange={(maxUses) => set({ maxUses })} />
      </Grid>
      <fieldset>
        <legend className="mb-1 text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Applies to</legend>
        <div className="flex flex-wrap gap-x-5">
          {SALE_CATEGORIES.map((c) => (
            <Check key={c.id} label={c.label} checked={d.appliesTo.includes(c.id)} onChange={(on) => toggleScope(c.id, on)} />
          ))}
          <Check label="All categories" checked={d.appliesTo.includes("all")} onChange={(on) => toggleScope("all", on)} />
        </div>
      </fieldset>
      <Check label="Code is active" checked={d.active} onChange={(active) => set({ active })} />
      <SaveRow action={action} label={promo ? "Save promo code" : "Create promo code"}>
        <button type="button" className={smallButton} onClick={onCancel}>
          Cancel
        </button>
      </SaveRow>
    </form>
  );
}

function CalloutEditor({ title, description, saved, now, save }: { title: string; description: string; saved: PromoCallout; now: number; save: (c: PromoCallout) => Promise<unknown> }) {
  const base = { ...saved, expiresAt: toLocalInput(saved.expiresAt) };
  const [edits, setEdits] = useState<Partial<PromoCallout>>({});
  const d = { ...base, ...edits };
  const action = useAction();
  const set = (patch: Partial<PromoCallout>) => setEdits((e) => ({ ...e, ...patch }));
  const live = calloutLive(saved, now);
  const expired = Boolean(saved.expiresAt && Date.parse(saved.expiresAt) <= now);

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      const next: PromoCallout = {
        enabled: d.enabled,
        title: d.title.trim(),
        text: d.text.trim(),
        ctaLabel: d.ctaLabel.trim(),
        href: safeLink(d.href),
        expiresAt: expiryFromInput(d.expiresAt, saved.expiresAt),
      };
      if (d.href.trim() && !next.href) throw new Error("Link must be a site path like /book or start with https://.");
      if (next.enabled && !next.title && !next.text) throw new Error("Add a title or text before turning this on.");
      await save(next);
      setEdits({});
      return `${title} saved.`;
    });
  }

  return (
    <Section title={title} description={description} actions={<Pill tone={live ? "ok" : saved.enabled && expired ? "warn" : "muted"}>{live ? "Live" : saved.enabled && expired ? "Expired" : "Off"}</Pill>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Check label={`Show ${title.toLowerCase()}`} checked={d.enabled} onChange={(enabled) => set({ enabled })} />
        <TextInput label="Title" maxLength={100} value={d.title} onChange={(v) => set({ title: v })} />
        <TextArea label="Text" rows={2} maxLength={300} value={d.text} onChange={(text) => set({ text })} />
        <Grid>
          <TextInput label="Button label" maxLength={40} placeholder="Learn more" value={d.ctaLabel} onChange={(ctaLabel) => set({ ctaLabel })} />
          <TextInput label="Link" maxLength={1000} placeholder="/book or https://" value={d.href} onChange={(href) => set({ href })} />
        </Grid>
        <TextInput label="Expires (ET, optional)" type="datetime-local" hint="Leave blank to keep it up until you turn it off." value={d.expiresAt} onChange={(expiresAt) => set({ expiresAt })} />
        {d.title || d.text ? (
          <div className="rounded-xl border border-[#E11D2E]/40 bg-[#E11D2E]/10 px-3 py-2.5 text-sm break-words text-white">
            <span className="mb-1 block text-[11px] font-semibold tracking-wide text-[#A1A1AA] uppercase">Preview</span>
            {d.title ? <strong className="mr-1.5">{d.title}</strong> : null}
            {d.text}
            {d.href ? <span className="ml-2 font-semibold text-[#FF8FA3] underline underline-offset-2">{d.ctaLabel || "Learn more"}</span> : null}
          </div>
        ) : null}
        <SaveRow action={action} label={`Save ${title.toLowerCase()}`} disabled={same(d, base)} />
      </form>
    </Section>
  );
}

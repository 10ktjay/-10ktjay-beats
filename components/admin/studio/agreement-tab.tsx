"use client";

import { useState, type FormEvent } from "react";
import { cx } from "@/lib/format";
import { nextAgreementVersion, sanitizeAgreementBody, type ServiceAgreement } from "@/lib/studio/agreement";
import { studioFetch } from "@/lib/studio/client";
import { AgreementBody } from "@/components/studio/agreement-body";
import {
  Grid,
  inset,
  Loading,
  muted,
  Notice,
  Pill,
  saveButton,
  Section,
  smallButton,
  stamp,
  StatusLine,
  TextArea,
  TextInput,
  useAction,
  useResource,
} from "@/components/admin/studio/studio-admin-ui";

const ENDPOINT = "/api/admin/studio/agreement";

type Acceptance = {
  id: string;
  order_id: string;
  agreement_version: string;
  accepted_by_name: string;
  accepted_by_email: string;
  accepted_at: string;
  ip_address: string | null;
  user_agent: string | null;
  agreement_snapshot_hash: string;
};
type AgreementData = {
  active: ServiceAgreement & { hash: string };
  versions: Array<ServiceAgreement & { isActive: boolean }>;
  acceptances: Acceptance[];
};

function suggestVersion(data: AgreementData) {
  const taken = new Set(data.versions.map((v) => v.version));
  let v = nextAgreementVersion(data.active.version);
  while (taken.has(v)) v = nextAgreementVersion(v);
  return v.length <= 20 ? v : "";
}

const draftFrom = (data: AgreementData) => ({ title: data.active.title, body: data.active.body, version: suggestVersion(data) });

/** Fetch exports so failures show inline instead of opening an error page. */
async function download(query: string, fallback: string) {
  const res = await fetch(`${ENDPOINT}/export?${query}`, { cache: "no-store" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Export failed (${res.status}).`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallback;
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
  return `Downloaded ${name}.`;
}

export function AgreementTab() {
  const { data, error, reload, setData } = useResource<AgreementData>(ENDPOINT);
  if (!data) return <Loading error={error} label="agreement" onRetry={() => void reload()} />;
  return <AgreementEditor data={data} onPublished={setData} />;
}

function AgreementEditor({ data, onPublished }: { data: AgreementData; onPublished: (d: AgreementData) => void }) {
  const [draft, setDraft] = useState(() => draftFrom(data));
  const [confirming, setConfirming] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const action = useAction();
  const set = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setConfirming(false);
  };
  const version = draft.version.trim() || suggestVersion(data);
  const unchanged = draft.title.trim() === data.active.title && sanitizeAgreementBody(draft.body) === data.active.body;

  function review(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      if (draft.title.trim().length < 3) throw new Error("Add an agreement title.");
      if (sanitizeAgreementBody(draft.body).length < 50) throw new Error("The agreement text needs at least 50 characters.");
      if (version && !/^[A-Za-z0-9._-]{1,20}$/.test(version)) throw new Error("Use letters, numbers, dots, or dashes for the version.");
      if (data.versions.some((v) => v.version === version)) throw new Error(`Version ${version} already exists. Choose a new version.`);
      setConfirming(true);
    });
  }

  function publish() {
    void action.run(async () => {
      const next = await studioFetch<AgreementData>(ENDPOINT, { body: { title: draft.title.trim(), body: draft.body, version } });
      onPublished(next);
      setDraft(draftFrom(next));
      setConfirming(false);
      return `Version ${next.active.version} is now live.`;
    });
  }

  return (
    <div className="space-y-5">
      <Section
        title="Service agreement"
        description={`Live now: version ${data.active.version}, effective ${stamp(data.active.effectiveAt)}. Publishing creates a new version, and agreements clients already signed never change.`}
      >
        <form onSubmit={review} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <TextInput label="Agreement title" required maxLength={160} value={draft.title} onChange={(title) => set({ title })} />
            <TextInput label="New version" maxLength={20} placeholder={suggestVersion(data)} value={draft.version} onChange={(v) => set({ version: v })} />
          </div>
          <Grid>
            <TextArea
              label="Agreement text"
              rows={22}
              mono
              required
              maxLength={60000}
              hint="Markdown: ## Heading, - list item, **bold**, [link](https://…). HTML is converted to text."
              value={draft.body}
              onChange={(body) => set({ body })}
            />
            <div className="min-w-0">
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Live preview</p>
              <div tabIndex={0} role="region" aria-label="Agreement preview" className={cx(inset, "max-h-[36rem] overflow-y-auto break-words")}>
                <p className="font-display text-lg font-semibold text-white">{draft.title || "Untitled agreement"}</p>
                <p className="mb-3 text-xs text-[#A1A1AA]">Version {version || "auto"}</p>
                <AgreementBody body={draft.body} />
              </div>
            </div>
          </Grid>
          {confirming ? (
            <div className="space-y-3" role="group" aria-label="Confirm publishing">
              <Notice tone="warn">
                Publish version {version || "(auto-numbered)"} now? New bookings must accept it right away, and published versions cannot be edited.
                {unchanged ? " The text is identical to the live version." : ""}
              </Notice>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={saveButton} disabled={action.busy} onClick={publish}>
                  {action.busy ? "Publishing…" : "Confirm publish"}
                </button>
                <button type="button" className={smallButton} disabled={action.busy} onClick={() => setConfirming(false)}>
                  Keep editing
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={saveButton}>
                Publish new version
              </button>
              <button type="button" className={smallButton} onClick={() => setDraft(draftFrom(data))}>
                Reset draft
              </button>
            </div>
          )}
          <StatusLine status={action.status} />
        </form>
      </Section>

      <Section title={`Version history (${data.versions.length})`}>
        <ul className="space-y-2">
          {data.versions.map((v) => (
            <li key={v.version} className={cx(inset, "space-y-3")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold break-words text-white">
                    <span className="min-w-0 break-words">
                      v{v.version} · {v.title}
                    </span>
                    {v.isActive ? <Pill tone="ok">Live</Pill> : null}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">Effective {stamp(v.effectiveAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallButton} aria-expanded={viewing === v.version} onClick={() => setViewing(viewing === v.version ? null : v.version)}>
                    {viewing === v.version ? "Hide text" : "View text"}
                  </button>
                  <button
                    type="button"
                    className={smallButton}
                    onClick={() => {
                      set({ title: v.title, body: v.body });
                      action.setStatus({ tone: "ok", text: `Copied version ${v.version} into the editor.` });
                    }}
                  >
                    Copy to editor
                  </button>
                </div>
              </div>
              {viewing === v.version ? (
                <div tabIndex={0} role="region" aria-label={`Version ${v.version} text`} className="max-h-96 overflow-y-auto border-t border-white/10 pt-3 break-words">
                  <AgreementBody body={v.body} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      <Acceptances rows={data.acceptances} />
    </div>
  );
}

const cell = "block min-w-0 break-words py-0.5 lg:table-cell lg:px-3 lg:py-3 lg:align-top";

function Acceptances({ rows }: { rows: Acceptance[] }) {
  const [query, setQuery] = useState("");
  const [orderId, setOrderId] = useState("");
  const action = useAction();
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => [r.accepted_by_name, r.accepted_by_email, r.order_id, r.agreement_version, r.ip_address ?? ""].some((v) => v.toLowerCase().includes(q))) : rows;
  const proof = (id: string) => void action.run(() => download(`order=${encodeURIComponent(id)}`, `agreement-proof-${id}.json`));

  return (
    <Section
      title="Acceptances"
      description={rows.length >= 200 ? "Showing the latest 200. Exports include up to 5,000." : "Every signed agreement, newest first."}
      actions={
        <>
          <button type="button" className={smallButton} disabled={action.busy} onClick={() => void action.run(() => download("format=csv", "agreement-acceptances.csv"))}>
            Export CSV
          </button>
          <button type="button" className={smallButton} disabled={action.busy} onClick={() => void action.run(() => download("format=json", "agreement-proof-all.json"))}>
            Export JSON
          </button>
        </>
      }
    >
      <Grid>
        <TextInput label="Search acceptances" type="search" placeholder="Name, email, order, version" value={query} onChange={setQuery} />
        <form
          noValidate
          className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const id = orderId.trim();
            if (!id) return action.setStatus({ tone: "error", text: "Enter an order ID." });
            proof(id);
          }}
        >
          <TextInput className="flex-1" label="Proof for order ID" placeholder="Order ID" value={orderId} onChange={setOrderId} />
          <button type="submit" className={cx(smallButton, "shrink-0 sm:mb-0.5")} disabled={action.busy}>
            Export proof
          </button>
        </form>
      </Grid>
      <StatusLine status={action.status} />
      {!shown.length ? (
        <p className={muted}>{rows.length ? "No acceptances match your search." : "No one has signed yet."}</p>
      ) : (
        <table className="block w-full text-left text-sm text-[#D4D4D8] lg:table lg:table-fixed">
          <thead className="sr-only lg:not-sr-only lg:table-header-group">
            <tr className="border-b border-white/10 text-xs tracking-wide text-[#A1A1AA] uppercase">
              <th scope="col" className="w-[26%] px-3 py-2">Signer</th>
              <th scope="col" className="w-[10%] px-3 py-2">Version</th>
              <th scope="col" className="w-[20%] px-3 py-2">Signed</th>
              <th scope="col" className="w-[14%] px-3 py-2">IP address</th>
              <th scope="col" className="w-[16%] px-3 py-2">Order</th>
              <th scope="col" className="w-[14%] px-3 py-2">Proof</th>
            </tr>
          </thead>
          <tbody className="block space-y-2 lg:table-row-group lg:space-y-0">
            {shown.map((r) => (
              <tr key={r.id} className="block rounded-xl border border-white/[0.08] bg-black/25 p-3 lg:table-row lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent">
                <td className={cell}>
                  <span className="block font-semibold text-white">{r.accepted_by_name}</span>
                  <span className="block text-xs break-all text-[#A1A1AA]">{r.accepted_by_email}</span>
                </td>
                <td className={cell}>
                  <span className="text-[#A1A1AA] lg:hidden">Version </span>
                  {r.agreement_version}
                </td>
                <td className={cell}>{stamp(r.accepted_at)}</td>
                <td className={cx(cell, "break-all")} title={r.user_agent ?? undefined}>
                  <span className="text-[#A1A1AA] lg:hidden">IP </span>
                  {r.ip_address || "—"}
                </td>
                <td className={cx(cell, "font-mono text-xs break-all")} title={r.order_id}>
                  {r.order_id}
                </td>
                <td className={cx(cell, "pt-2")}>
                  <button type="button" className={smallButton} disabled={action.busy} aria-label={`Export proof for ${r.accepted_by_name}, order ${r.order_id}`} onClick={() => proof(r.order_id)}>
                    Export
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

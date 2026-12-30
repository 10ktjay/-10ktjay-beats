"use client";

import { useState } from "react";
import { cx, isEmail } from "@/lib/format";
import { putFile, studioFetch } from "@/lib/studio/client";
import { DEFAULT_MIX_CHECKLIST, DEFAULT_VIDEO_CHECKLIST, safeHttp, safeLink, type ChecklistItem, type PodcastSample, type SocialLink } from "@/lib/studio/config";
import { ConfigForm, RowControls, type SetDraft } from "@/components/admin/studio/config-form";
import { PodcastEditorEmbed } from "@/components/admin/studio/services-tab";
import {
  ADMIN_LINKS,
  AdminLink,
  FilePicker,
  Grid,
  inset,
  muted,
  Progress,
  Section,
  smallButton,
  StatusLine,
  TextArea,
  TextInput,
  useAction,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

const INTROS = [
  { key: "video", label: "Video & clips intro" },
  { key: "mix", label: "Mixing & mastering intro" },
  { key: "aiMaster", label: "Instant AI Master intro" },
] as const;

export function ContentTab({ config, canEdit, has, saveConfig, navigate }: StudioTabProps) {
  const pricing = has("pricing_view") || has("pricing_edit");
  return (
    <div className="space-y-5">
      {has("faq") ? (
        <Section
          title="FAQ"
          description="Questions and answers are managed in the existing FAQ editor."
          actions={
            <AdminLink href={ADMIN_LINKS.faq} navigate={navigate}>
              Open FAQ editor
            </AdminLink>
          }
        >
          {null}
        </Section>
      ) : null}
      {pricing ? (
        <PodcastEditorEmbed
          title="Podcast intro & checklist"
          description="The Podcast Editing intro and prep checklist live in the existing Podcast Editing editor."
          canEdit={has("pricing_edit")}
          navigate={navigate}
        />
      ) : null}

      {canEdit("intros") && config.intros ? (
        <ConfigForm
          title="Section intros"
          description="Short text at the top of each booking section. Leave blank to show no extra intro."
          label="Save intros"
          saved={config.intros}
          clean={(v) => ({ video: v.video.trim(), mix: v.mix.trim(), aiMaster: v.aiMaster.trim() })}
          save={(intros) => saveConfig({ intros })}
        >
          {(v, set) =>
            INTROS.map(({ key, label }) => (
              <TextArea key={key} label={label} rows={2} maxLength={500} value={v[key]} onChange={(text) => set((p) => ({ ...p, [key]: text }))} />
            ))
          }
        </ConfigForm>
      ) : null}

      {canEdit("checklists") && config.checklists ? (
        <ConfigForm
          title="Prep checklists"
          description="What clients should prepare before booking. Up to 12 items each."
          label="Save checklists"
          saved={config.checklists}
          clean={(v) => ({ video: cleanList(v.video, "Video"), mix: cleanList(v.mix, "Mixing") })}
          save={(checklists) => saveConfig({ checklists })}
        >
          {(v, set) => (
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
              <Checklist name="Video" items={v.video} fallback={DEFAULT_VIDEO_CHECKLIST} set={(fn) => set((p) => ({ ...p, video: fn(p.video) }))} />
              <Checklist name="Mixing" items={v.mix} fallback={DEFAULT_MIX_CHECKLIST} set={(fn) => set((p) => ({ ...p, mix: fn(p.mix) }))} />
            </div>
          )}
        </ConfigForm>
      ) : null}

      {canEdit("podcastSamples") && config.podcastSamples ? <Samples saved={config.podcastSamples} save={(podcastSamples) => saveConfig({ podcastSamples })} /> : null}

      {canEdit("contactEmail") && canEdit("supportEmail") ? (
        <ConfigForm
          title="Contact emails"
          label="Save emails"
          saved={{ contactEmail: config.contactEmail ?? "", supportEmail: config.supportEmail ?? "" }}
          clean={(v) => {
            const next = { contactEmail: v.contactEmail.trim(), supportEmail: v.supportEmail.trim() };
            if (!isEmail(next.contactEmail)) throw new Error("Enter a valid contact email.");
            if (!isEmail(next.supportEmail)) throw new Error("Enter a valid support email.");
            return next;
          }}
          save={saveConfig}
        >
          {(v, set) => (
            <Grid>
              <TextInput label="Contact email" type="email" required maxLength={200} value={v.contactEmail} onChange={(contactEmail) => set((p) => ({ ...p, contactEmail }))} />
              <TextInput label="Support email" type="email" required maxLength={200} value={v.supportEmail} onChange={(supportEmail) => set((p) => ({ ...p, supportEmail }))} />
            </Grid>
          )}
        </ConfigForm>
      ) : null}

      {canEdit("socials") && config.socials ? (
        <ConfigForm
          title="Social links"
          description="Up to 14 links, shown in this order."
          label="Save social links"
          saved={config.socials}
          clean={(list) =>
            list.map((s, i) => {
              const label = s.label.trim();
              const href = safeHttp(s.href);
              if (!label) throw new Error(`Social link ${i + 1} needs a label.`);
              if (!href) throw new Error(`${label} needs a link that starts with https://.`);
              return { label, href };
            })
          }
          save={(socials) => saveConfig({ socials })}
        >
          {(list, set) => {
            const edit = (i: number, patch: Partial<SocialLink>) => set((l) => l.map((s, j) => (i === j ? { ...s, ...patch } : s)));
            return (
              <>
                {!list.length ? <p className={muted}>No social links.</p> : null}
                {list.map((s, i) => (
                  <div key={i} className={cx(inset, "grid grid-cols-1 items-end gap-3 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]")}>
                    <TextInput label={`Link ${i + 1} label`} maxLength={40} value={s.label} onChange={(label) => edit(i, { label })} />
                    <TextInput label={`Link ${i + 1} URL`} type="url" maxLength={1000} placeholder="https://" value={s.href} onChange={(href) => edit(i, { href })} />
                    <RowControls list={list} index={i} name={s.label || `link ${i + 1}`} set={set} />
                  </div>
                ))}
                <button type="button" className={smallButton} disabled={list.length >= 14} onClick={() => set((l) => [...l, { label: "", href: "" }])}>
                  Add social link
                </button>
              </>
            );
          }}
        </ConfigForm>
      ) : null}
    </div>
  );
}

function cleanList(list: ChecklistItem[], name: string) {
  return list.map((item, i) => {
    const text = item.text.trim();
    if (!text) throw new Error(`${name} checklist item ${i + 1} needs text.`);
    return { label: item.label.trim(), text };
  });
}

function Checklist({ name, items, fallback, set }: { name: string; items: ChecklistItem[]; fallback: ChecklistItem[]; set: SetDraft<ChecklistItem[]> }) {
  const edit = (i: number, patch: Partial<ChecklistItem>) => set((l) => l.map((item, j) => (i === j ? { ...item, ...patch } : item)));
  return (
    <div className="min-w-0 space-y-3">
      <h4 className="text-sm font-semibold text-white">{name === "Mixing" ? "Mixing & mastering checklist" : "Video checklist"}</h4>
      {!items.length ? <p className={muted}>No items.</p> : null}
      {items.map((item, i) => (
        <div key={i} className={cx(inset, "space-y-3")}>
          <TextInput label={`${name} item ${i + 1} label (optional)`} maxLength={60} value={item.label} onChange={(label) => edit(i, { label })} />
          <TextArea label={`${name} item ${i + 1} text`} maxLength={800} value={item.text} onChange={(text) => edit(i, { text })} />
          <RowControls list={items} index={i} name={`${name} item ${i + 1}`} set={set} />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={smallButton} disabled={items.length >= 12} onClick={() => set((l) => [...l, { label: "", text: "" }])}>
          Add {name.toLowerCase()} item
        </button>
        <button type="button" className={smallButton} onClick={() => set(() => fallback)}>
          Restore default {name.toLowerCase()} list
        </button>
      </div>
    </div>
  );
}

const SAMPLE_ACCEPT = ".mp3,.wav,.m4a,.aac,.ogg,.flac,.aif,.aiff";

function Samples({ saved, save }: { saved: PodcastSample[]; save: (list: PodcastSample[]) => Promise<unknown> }) {
  const [uploading, setUploading] = useState(0);
  return (
    <ConfigForm
      title="Podcast Before/After samples"
      description="Public audio samples for the Podcast Editing page. Paste a link or upload an audio file up to 80 MB. Up to 8 samples."
      label="Save samples"
      locked={uploading > 0}
      saved={saved}
      clean={(list) =>
        list.map((s, i) => {
          const beforeUrl = safeLink(s.beforeUrl);
          const afterUrl = safeLink(s.afterUrl);
          const name = s.title.trim() || `Sample ${i + 1}`;
          if ((s.beforeUrl.trim() && !beforeUrl) || (s.afterUrl.trim() && !afterUrl)) throw new Error(`${name}: audio links must start with https:// or /.`);
          if (!beforeUrl && !afterUrl) throw new Error(`${name} needs a before or after file.`);
          return { id: s.id, title: s.title.trim(), beforeUrl, afterUrl };
        })
      }
      save={save}
    >
      {(list, set) => (
        <>
          {!list.length ? <p className={muted}>No samples yet. The player stays hidden until you add one.</p> : null}
          {list.map((s, i) => {
            const edit = (patch: Partial<PodcastSample>) => set((l) => l.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
            const busy = (delta: number) => setUploading((n) => n + delta);
            return (
              <div key={s.id} className={cx(inset, "space-y-3")}>
                <TextInput label={`Sample ${i + 1} title`} maxLength={100} value={s.title} onChange={(title) => edit({ title })} />
                <Grid>
                  <SampleFile label={`Sample ${i + 1} before`} value={s.beforeUrl} onChange={(beforeUrl) => edit({ beforeUrl })} onBusy={busy} />
                  <SampleFile label={`Sample ${i + 1} after`} value={s.afterUrl} onChange={(afterUrl) => edit({ afterUrl })} onBusy={busy} />
                </Grid>
                <RowControls list={list} index={i} name={s.title || `sample ${i + 1}`} set={set} />
              </div>
            );
          })}
          <button
            type="button"
            className={smallButton}
            disabled={list.length >= 8}
            onClick={() => {
              const id = `sample-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
              set((l) => [...l, { id, title: "", beforeUrl: "", afterUrl: "" }]);
            }}
          >
            Add sample
          </button>
        </>
      )}
    </ConfigForm>
  );
}

function SampleFile({ label, value, onChange, onBusy }: { label: string; value: string; onChange: (url: string) => void; onBusy: (delta: number) => void }) {
  const action = useAction();
  const [pct, setPct] = useState(0);
  const src = safeLink(value);

  function upload(file: File) {
    void action.run(async () => {
      if (file.size > 80 * 1024 * 1024) throw new Error("Samples must be 80 MB or smaller.");
      setPct(0);
      onBusy(1);
      try {
        const target = await studioFetch<{ uploadUrl: string; contentType: string; url: string }>("/api/admin/studio/samples", {
          body: { filename: file.name, size: file.size },
        });
        await putFile(target.uploadUrl, file, target.contentType, setPct);
        onChange(target.url);
        return "Uploaded. Save samples to publish it.";
      } finally {
        onBusy(-1);
      }
    });
  }

  return (
    <div className="min-w-0 space-y-2">
      <TextInput label={`${label} URL`} maxLength={1000} placeholder="https://" disabled={action.busy} value={value} onChange={onChange} />
      <FilePicker label={`Upload ${label} audio`} text={value ? "Replace audio" : "Upload audio"} accept={SAMPLE_ACCEPT} disabled={action.busy} onFile={upload} />
      {action.busy ? <Progress value={pct} label={`Uploading ${label.toLowerCase()}`} /> : null}
      <StatusLine status={action.status} />
      {src ? <audio key={src} src={src} controls preload="none" aria-label={`${label} audio`} className="w-full min-w-0" /> : null}
    </div>
  );
}

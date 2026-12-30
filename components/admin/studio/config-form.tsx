"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { same, SaveRow, Section, smallButton, useAction } from "@/components/admin/studio/studio-admin-ui";

export type SetDraft<T> = (update: (prev: T) => T) => void;

/** One independently saved config section. `clean` validates and may throw. */
export function ConfigForm<T>({
  title,
  description,
  saved,
  save,
  clean,
  label,
  locked,
  children,
}: {
  title: string;
  description?: ReactNode;
  saved: T;
  save: (next: T) => Promise<unknown>;
  clean?: (draft: T) => T;
  label: string;
  locked?: boolean;
  children: (draft: T, set: SetDraft<T>) => ReactNode;
}) {
  const [edit, setEdit] = useState<{ value: T } | null>(null);
  const action = useAction();
  const draft = edit ? edit.value : saved;
  const dirty = !same(draft, saved);
  const set: SetDraft<T> = (update) => setEdit((prev) => ({ value: update(prev ? prev.value : saved) }));

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      await save(clean ? clean(draft) : draft);
      setEdit(null);
      return "Saved.";
    });
  }

  return (
    <Section title={title} description={description}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <fieldset disabled={action.busy} className="space-y-4">
          {children(draft, set)}
        </fieldset>
        <SaveRow action={action} label={label} disabled={!dirty || locked}>
          {dirty ? (
            <button type="button" className={smallButton} disabled={action.busy || locked} onClick={() => setEdit(null)}>
              Discard
            </button>
          ) : null}
        </SaveRow>
      </form>
    </Section>
  );
}

export function moveItem<T>(list: T[], index: number, by: -1 | 1) {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export function RowControls<T>({ list, index, name, set }: { list: T[]; index: number; name: string; set: SetDraft<T[]> }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={smallButton} disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => set((l) => moveItem(l, index, -1))}>
        Up
      </button>
      <button type="button" className={smallButton} disabled={index === list.length - 1} aria-label={`Move ${name} down`} onClick={() => set((l) => moveItem(l, index, 1))}>
        Down
      </button>
      <button type="button" className={smallButton} aria-label={`Remove ${name}`} onClick={() => set((l) => l.filter((_, i) => i !== index))}>
        Remove
      </button>
    </div>
  );
}

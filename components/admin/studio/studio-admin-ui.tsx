"use client";

import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ADMIN_GLASS } from "@/lib/admin-ui";
import type { PermissionKey } from "@/lib/auth/permissions";
import { cx } from "@/lib/format";
import type { PromoRow } from "@/lib/site-cms";
import { formatSession, isValidDate, minutesOf, zonedDate, zonedTime, zonedToUtc } from "@/lib/studio/calendar";
import { errorText, studioFetch } from "@/lib/studio/client";
import type { StudioConfig } from "@/lib/studio/config";
import { inputClass, primaryButton } from "@/components/ui";
import { smallButton } from "@/components/studio/shared";

export { smallButton };

export const control = cx(inputClass, "min-w-0 disabled:cursor-not-allowed disabled:opacity-60");
export const inset = "min-w-0 rounded-xl border border-white/[0.08] bg-black/25 p-3 sm:p-4";
export const muted = "text-sm leading-6 text-[#A1A1AA]";
export const dangerButton =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-[#E11D2E]/60 bg-[#E11D2E]/15 px-3.5 py-1.5 text-xs font-semibold text-[#FCA5A5] transition hover:bg-[#E11D2E]/25 disabled:cursor-not-allowed disabled:opacity-40";
export const saveButton = cx(primaryButton, "max-w-full");

/* ---------- Data ---------- */

export type ConfigKey = keyof StudioConfig;
export type ConfigPatch = Partial<StudioConfig>;

export type StudioAdminConfig = {
  config: ConfigPatch;
  editable: ConfigKey[];
  perms: PermissionKey[];
  promos: PromoRow[];
};

export type StudioTabProps = {
  config: ConfigPatch;
  canEdit: (key: ConfigKey) => boolean;
  has: (perm: PermissionKey) => boolean;
  /** PATCHes only the keys that differ from the saved config. */
  saveConfig: (patch: ConfigPatch) => Promise<ConfigPatch>;
  navigate: (href: string) => void;
};

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function changedKeys(saved: ConfigPatch, patch: ConfigPatch): ConfigPatch {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(patch) as ConfigKey[]) {
    if (!same(saved[key], patch[key])) out[key] = patch[key];
  }
  return out as ConfigPatch;
}

/** GET on mount. `now` is captured when the data arrives so render stays pure. */
export function useResource<T>(url: string) {
  const [state, setState] = useState<{ data: T | null; error: string; now: number }>({ data: null, error: "", now: 0 });

  const reload = useCallback(
    () =>
      studioFetch<T>(url).then(
        (data) => {
          setState({ data, error: "", now: Date.now() });
          return data as T | null;
        },
        (err: unknown) => {
          setState((prev) => ({ ...prev, error: errorText(err) }));
          return null;
        },
      ),
    [url],
  );

  useEffect(() => {
    let active = true;
    studioFetch<T>(url).then(
      (data) => {
        if (active) setState({ data, error: "", now: Date.now() });
      },
      (err: unknown) => {
        if (active) setState({ data: null, error: errorText(err), now: Date.now() });
      },
    );
    return () => {
      active = false;
    };
  }, [url]);

  const setData = useCallback((next: T | ((prev: T) => T)) => {
    setState((prev) => {
      if (typeof next === "function") return prev.data ? { ...prev, data: (next as (p: T) => T)(prev.data) } : prev;
      return { data: next, error: "", now: Date.now() };
    });
  }, []);

  return { ...state, reload, setData };
}

export type Status = { tone: "ok" | "error"; text: string } | null;

/** One in-flight action at a time with inline feedback. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const lock = useRef(false);

  const run = useCallback(async (task: () => Promise<string | void>) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setStatus(null);
    try {
      const text = await task();
      if (text) setStatus({ tone: "ok", text });
      return true;
    } catch (err) {
      setStatus({ tone: "error", text: errorText(err) });
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, status, setStatus, run };
}

export type Action = ReturnType<typeof useAction>;

/* ---------- Values ---------- */

export const numText = (value: number | null | undefined) => (value == null ? "" : String(value));

/** Blank is null. Throws on anything that is not a non-negative amount. */
export function parseAmount(value: string, label: string, max = 100000): number | null {
  const raw = value.trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${label} must be a number from 0 to ${max}.`);
  return Math.round(n * 100) / 100;
}

export function requireAmount(value: string, label: string, max = 100000) {
  const n = parseAmount(value, label, max);
  if (n == null) throw new Error(`Enter ${label.toLowerCase()}.`);
  return n;
}

export function parseWhole(value: string, label: string, min: number, max: number) {
  const n = Number(value);
  if (!value.trim() || !Number.isInteger(n) || n < min || n > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
}

/** Lenient read for live previews. */
export function peekAmount(value: string): number | null {
  const n = value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function stamp(iso: string | null | undefined) {
  return iso && Number.isFinite(Date.parse(iso)) ? formatSession(iso) : "";
}

export function dayLabel(date: string | null | undefined) {
  if (!date) return "";
  if (!isValidDate(date)) return date;
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** ISO instant to a datetime-local value in Eastern Time. */
export function toLocalInput(iso: string | null | undefined) {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? `${zonedDate(ms)}T${zonedTime(ms)}` : "";
}

export function fromLocalInput(value: string) {
  if (!value) return "";
  const [date, time = ""] = value.split("T");
  const minutes = minutesOf(time.slice(0, 5));
  if (!isValidDate(date) || Number.isNaN(minutes)) throw new Error("Enter a valid expiry date and time.");
  return new Date(zonedToUtc(date, minutes)).toISOString();
}

/** Keep the stored instant when the minute-precision input was not touched. */
export function expiryFromInput(value: string, original: string | null | undefined) {
  return original && value === toLocalInput(original) ? original : fromLocalInput(value);
}

/* ---------- Layout ---------- */

export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx(ADMIN_GLASS, "min-w-0 space-y-4 p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
          {description ? <p className={cx(muted, "mt-1")}>{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return (
    <div
      className={cx(
        "grid grid-cols-1 gap-3",
        cols === 2 && "sm:grid-cols-2",
        cols === 3 && "sm:grid-cols-2 lg:grid-cols-3",
        cols === 4 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {children}
    </div>
  );
}

export function StatusLine({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p
      role={status.tone === "error" ? "alert" : "status"}
      className={cx(
        "min-w-0 rounded-xl border px-3 py-2 text-sm break-words",
        status.tone === "ok" ? "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-200" : "border-[#E11D2E]/50 bg-[#E11D2E]/10 text-[#FCA5A5]",
      )}
    >
      {status.text}
    </p>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={cx(
        "rounded-xl border px-3 py-2.5 text-sm leading-6 break-words",
        tone === "warn" ? "border-amber-300/40 bg-amber-300/[0.08] text-amber-100" : "border-white/10 bg-white/[0.03] text-[#D4D4D8]",
      )}
    >
      {children}
    </div>
  );
}

export function Loading({ error, label, onRetry }: { error: string; label: string; onRetry: () => void }) {
  if (!error) return <p className={muted} role="status">Loading {label}…</p>;
  return (
    <div className="space-y-3">
      <StatusLine status={{ tone: "error", text: error }} />
      <button type="button" className={smallButton} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function Pill({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "ok" | "warn" | "accent" }) {
  const tones = {
    muted: "border-white/15 text-[#A1A1AA]",
    ok: "border-emerald-400/40 text-emerald-200",
    warn: "border-amber-300/40 text-amber-200",
    accent: "border-[#E11D2E]/50 text-[#FCA5A5]",
  };
  return <span className={cx("inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold break-words", tones[tone])}>{children}</span>;
}

export function SaveRow({ action, label = "Save changes", disabled, children }: { action: Action; label?: string; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" className={saveButton} disabled={action.busy || disabled}>
        {action.busy ? "Saving…" : label}
      </button>
      {children}
      <StatusLine status={action.status} />
    </div>
  );
}

/* ---------- Inputs ---------- */

type Base = { label: string; hint?: ReactNode; className?: string; hideLabel?: boolean };

function Labeled({ id, label, hint, className, hideLabel, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase"}>
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs leading-5 text-[#A1A1AA]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextProps = Base & {
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "url" | "number" | "date" | "time" | "datetime-local" | "search";
  placeholder?: string;
  maxLength?: number;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  required?: boolean;
  disabled?: boolean;
};

export function TextInput({ label, hint, className, hideLabel, value, onChange, type = "text", ...rest }: TextProps) {
  const id = useId();
  return (
    <Labeled id={id} label={label} hint={hint} className={className} hideLabel={hideLabel}>
      <input
        id={id}
        type={type}
        className={control}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Labeled>
  );
}

export function MoneyInput(props: Omit<TextProps, "type">) {
  return <TextInput type="number" min={0} max={100000} step="0.01" {...props} />;
}

export function TextArea({
  label,
  hint,
  className,
  hideLabel,
  value,
  onChange,
  rows = 3,
  mono,
  ...rest
}: Base & {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  mono?: boolean;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Labeled id={id} label={label} hint={hint} className={className} hideLabel={hideLabel}>
      <textarea
        id={id}
        rows={rows}
        className={cx(control, "resize-y leading-6", mono && "font-mono")}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Labeled>
  );
}

export function SelectInput({
  label,
  hint,
  className,
  hideLabel,
  value,
  onChange,
  options,
  disabled,
}: Base & {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Labeled id={id} label={label} hint={hint} className={className} hideLabel={hideLabel}>
      <select
        id={id}
        className={control}
        value={value}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled} className="bg-[#111114]">
            {o.label}
          </option>
        ))}
      </select>
    </Labeled>
  );
}

export function Check({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm text-white">
        <input
          id={id}
          type="checkbox"
          className="h-4 w-4 shrink-0 accent-[#E11D2E]"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="min-w-0">{label}</span>
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="pl-6.5 text-xs leading-5 text-[#A1A1AA]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** File picker styled as a button. The input keeps a real label. */
export function FilePicker({
  label,
  text,
  accept,
  disabled,
  onFile,
}: {
  label: string;
  text: string;
  accept: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  const id = useId();
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onFile(file);
  }
  return (
    <span className="relative inline-flex">
      <input id={id} type="file" accept={accept} disabled={disabled} onChange={pick} className="peer sr-only" />
      <label
        htmlFor={id}
        className={cx(
          smallButton,
          "cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#E11D2E] peer-disabled:cursor-not-allowed peer-disabled:opacity-40",
        )}
      >
        <span aria-hidden="true">{text}</span>
        <span className="sr-only">{label}</span>
      </label>
    </span>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-1">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-[#E11D2E] transition-[width]" style={{ width: `${value}%` }} />
      </div>
      <p className="text-xs break-words text-[#D4D4D8]">
        {label} · {value}%
      </p>
    </div>
  );
}

/** Two-step button for destructive actions. */
export function ConfirmButton({ label, confirmLabel, onConfirm, disabled }: { label: string; confirmLabel: string; onConfirm: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={smallButton} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap gap-2">
      <button
        type="button"
        className={dangerButton}
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button type="button" className={smallButton} onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}

/* ---------- Links into the rest of /admin ---------- */

export const ADMIN_LINKS = {
  podcast: "/admin?tab=owner&occ=sales&sub=pricing&pane=podcast",
  masterSale: "/admin?tab=owner&occ=sales&sub=pricing&pane=master&cat=packages",
  promos: "/admin?tab=owner&occ=sales&sub=ops&pane=promos",
  faq: "/admin?tab=owner&occ=site&sub=faq&pane=manage",
};

export const bookingHref = (id: string) => `/admin?tab=orders&booking=${encodeURIComponent(id)}`;

export function AdminLink({ href, navigate, children }: { href: string; navigate: (href: string) => void; children: ReactNode }) {
  return (
    <a
      href={href}
      className={smallButton}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </a>
  );
}

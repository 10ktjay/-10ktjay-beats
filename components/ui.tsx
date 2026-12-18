import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-gold";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";

export const ghostButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-panel px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-panel-hover disabled:cursor-not-allowed disabled:opacity-40";

export const playButton =
  "grid place-items-center rounded-full bg-studio text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold tracking-wide text-secondary uppercase">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-xs leading-5 text-muted">{hint}</p> : null}
    </div>
  );
}

export function Banner({
  tone,
  children,
}: {
  tone: "ok" | "error";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "ok"
          ? "rounded-xl border border-gold/40 bg-panel px-3 py-2 text-sm text-secondary"
          : "rounded-xl border border-studio/50 bg-panel px-3 py-2 text-sm text-secondary"
      }
    >
      {children}
    </p>
  );
}

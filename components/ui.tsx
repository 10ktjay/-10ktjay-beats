import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none transition duration-200 placeholder:text-zinc-500 focus:border-accent";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-black transition duration-200 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40";

export const ghostButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition duration-200 hover:border-accent/70 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40";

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
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold tracking-wide text-zinc-300">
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
          ? "rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-amber-100"
          : "rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200"
      }
    >
      {children}
    </p>
  );
}

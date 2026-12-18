import type { ReactNode } from "react";

export const surfacePanel =
  "surface-panel rounded-2xl";

export const inputClass =
  "w-full rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2.5 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-white/40 focus:border-accent active:scale-[0.99]";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-ink transition-all duration-200 hover:bg-amber hover:shadow-[0_0_24px_rgba(212,175,55,0.28)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

export const ghostButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-accent/45 bg-white/[0.03] px-4 py-2.5 text-sm font-semibold text-foreground transition-all duration-200 hover:border-amber hover:bg-accent/10 hover:shadow-[0_0_20px_rgba(212,175,55,0.18)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

export const playButton =
  "grid place-items-center rounded-full bg-studio text-white transition-all duration-200 hover:bg-studio-hover hover:shadow-[0_0_22px_rgba(239,68,68,0.45)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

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
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold tracking-wide text-white/50">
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
          ? "rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-[#F8E7B0]"
          : "rounded-xl border border-studio/40 bg-studio/10 px-3 py-2 text-sm text-red-100"
      }
    >
      {children}
    </p>
  );
}

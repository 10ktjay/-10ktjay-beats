import type { ReactNode } from "react";

export const inputClass =
  "input-control w-full rounded-xl border border-white/12 bg-[#0f0f13]/88 px-3 py-2.5 text-base text-white outline-none transition placeholder:text-muted backdrop-blur-xl focus:border-[#C81D48] focus:shadow-[0_0_0_1px_rgba(200,29,72,0.45)] sm:text-sm";

export const primaryButton =
  "btn-crimson inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:transform-none";

export const ghostButton =
  "glass-soft inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:border-[#C81D48]/40 hover:bg-white/[0.06] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

export const playButton =
  "grid place-items-center rounded-full bg-[#C81D48] text-white shadow-[0_0_18px_rgba(158,16,50,0.4)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

export const cardClass =
  "card-surface rounded-2xl border border-white/12 bg-[#0f0f13]/88 p-5 backdrop-blur-xl sm:p-6";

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
          ? "rounded-xl border border-[#C81D48]/40 bg-black/40 px-3 py-2 text-sm text-secondary backdrop-blur-md"
          : "rounded-xl border border-[#C81D48]/50 bg-black/40 px-3 py-2 text-sm text-secondary backdrop-blur-md"
      }
    >
      {children}
    </p>
  );
}

export function PopularBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-[#C81D48] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] text-white uppercase shadow-[0_0_14px_rgba(200,29,72,0.4)]">
      Popular
    </span>
  );
}

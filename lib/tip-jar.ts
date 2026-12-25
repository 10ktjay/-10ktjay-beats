export type TipJarSettings = {
  enabled: boolean;
  presets: number[];
  cta: string;
  min_custom: number;
};

export const DEFAULT_TIP_JAR: TipJarSettings = {
  enabled: true,
  presets: [5, 10, 25, 50],
  cta: "Leave a donation",
  min_custom: 1,
};

const LEGACY_TIP_CTAS = new Set(["send a tip", "leave a tip"]);

/** Visible tip button labels. Leaves any custom owner CTA unchanged. */
export function tipCtaLabel(cta: string | null | undefined) {
  const value = (cta || "").trim();
  if (!value || LEGACY_TIP_CTAS.has(value.toLowerCase())) return DEFAULT_TIP_JAR.cta;
  return value;
}

export type TipSource =
  | "modal"
  | "nav"
  | "footer"
  | "react"
  | "contact"
  | "cart"
  | "book"
  | "beats"
  | "vault";

export function mergeTipJar(raw: unknown): TipJarSettings {
  const base: TipJarSettings = {
    ...DEFAULT_TIP_JAR,
    presets: [...DEFAULT_TIP_JAR.presets],
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const record = raw as Record<string, unknown>;
  if (typeof record.enabled === "boolean") base.enabled = record.enabled;
  if (typeof record.cta === "string" && record.cta.trim()) {
    base.cta = tipCtaLabel(record.cta.trim().slice(0, 48));
  }
  const min = Number(record.min_custom);
  if (Number.isFinite(min) && min >= 1) base.min_custom = Math.floor(min);
  if (Array.isArray(record.presets)) {
    const next = record.presets
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value >= 1)
      .map((value) => Math.round(value * 100) / 100)
      .slice(0, 8);
    if (next.length) base.presets = next;
  }
  return base;
}

/** Accept custom tip as entered — no rounding/"clean" beyond 2 decimal places for Stripe cents. */
export function parseTipAmountDollars(raw: unknown, minCustom = 1): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw < minCustom) return null;
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^\$/, "");
  if (!trimmed) return null;
  // Skip "clean" — allow 1.5, 1.99, etc. Reject non-numeric / empty.
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < minCustom) return null;
  return Math.round(value * 100) / 100;
}

export function tipDonorDisplayName(name: string | null | undefined) {
  const trimmed = (name || "").trim();
  return trimmed.length >= 1 ? trimmed.slice(0, 80) : "Anonymous";
}

export function tipMessageOrNull(message: string | null | undefined) {
  const trimmed = (message || "").trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 200);
}

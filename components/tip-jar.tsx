"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { money } from "@/lib/format";
import { DEFAULT_TIP_JAR, tipCtaLabel, type TipJarSettings, type TipSource } from "@/lib/tip-jar";
import { DEFAULT_SITE_SETTINGS } from "@/lib/site-cms";
import { Portal } from "@/components/portal";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { cx } from "@/lib/format";

type TipJarContextValue = {
  settings: TipJarSettings;
  open: boolean;
  openTipJar: (source?: TipSource) => void;
  closeTipJar: () => void;
};

const TipJarContext = createContext<TipJarContextValue | null>(null);

export function useTipJar() {
  const value = useContext(TipJarContext);
  if (!value) throw new Error("useTipJar must be used within TipJarProvider");
  return value;
}

export function useTipJarOptional() {
  return useContext(TipJarContext);
}

export function TipJarProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<TipJarSettings>(DEFAULT_TIP_JAR);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<TipSource>("modal");

  useEffect(() => {
    let active = true;
    fetch("/api/site/content", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; settings?: { tip_jar?: TipJarSettings } }) => {
        if (!active || !data?.settings?.tip_jar) return;
        setSettings({
          ...DEFAULT_TIP_JAR,
          ...data.settings.tip_jar,
          presets: data.settings.tip_jar.presets?.length
            ? data.settings.tip_jar.presets
            : DEFAULT_TIP_JAR.presets,
        });
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      active = false;
    };
  }, []);

  const openTipJar = useCallback((next: TipSource = "modal") => {
    setSource(next);
    setOpen(true);
  }, []);

  const closeTipJar = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ settings, open, openTipJar, closeTipJar }),
    [settings, open, openTipJar, closeTipJar],
  );

  return (
    <TipJarContext.Provider value={value}>
      {children}
      {open && settings.enabled ? (
        <TipJarModal source={source} settings={settings} onClose={closeTipJar} />
      ) : null}
    </TipJarContext.Provider>
  );
}

export function TipJarButton({
  source = "modal",
  className,
  label,
  onOpen,
}: {
  source?: TipSource;
  className?: string;
  label?: string;
  onOpen?: () => void;
}) {
  const tip = useTipJarOptional();
  if (!tip?.settings.enabled) return null;
  const text = tipCtaLabel(label || tip.settings.cta || DEFAULT_SITE_SETTINGS.tip_jar.cta);
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onOpen?.();
        tip.openTipJar(source);
      }}
    >
      {text}
    </button>
  );
}

function TipJarModal({
  source,
  settings,
  onClose,
}: {
  source: TipSource;
  settings: TipJarSettings;
  onClose: () => void;
}) {
  const [amountMode, setAmountMode] = useState<"preset" | "custom">("preset");
  const [preset, setPreset] = useState(settings.presets[0] ?? 5);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [shoutout, setShoutout] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    const amount = amountMode === "custom" ? custom : preset;
    setPending(true);
    try {
      const response = await fetch("/api/checkout/tip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          name: name.trim() || "Anonymous",
          message: message.trim().slice(0, 200),
          shoutout,
          source,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        error?: string;
        message?: string;
        stubbed?: boolean;
      } | null;
      if (!response.ok || !data?.ok || !data.url) {
        setError(data?.error ?? "Could not start tip checkout.");
        return;
      }
      if (data.stubbed) setNote(data.message ?? "Tip recorded (Stripe stubbed).");
      window.location.href = data.url;
    } catch {
      setError("Could not reach tip checkout.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Portal>
    <div className="fixed inset-0 z-[85] flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Close tip jar" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tip-jar-title"
        className="panel-modal relative z-10 w-full max-w-md rounded-2xl p-5"
      >
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#E11D2E] uppercase">Tip jar</p>
        <h2 id="tip-jar-title" className="mt-1 font-display text-2xl font-semibold text-white">
          {tipCtaLabel(settings.cta)}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
          One-time support via Stripe. Optional name defaults to Anonymous. Custom amounts stay as entered (min $
          {settings.min_custom}).
        </p>

        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {settings.presets.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setAmountMode("preset");
                  setPreset(value);
                }}
                className={cx(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  amountMode === "preset" && preset === value
                    ? "border-[#E11D2E] bg-[#E11D2E]/20 text-[#FF5C7C]"
                    : "border-white/15 bg-black/30 text-secondary hover:text-foreground",
                )}
              >
                {money(value)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAmountMode("custom")}
              className={cx(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                amountMode === "custom"
                  ? "border-[#E11D2E] bg-[#E11D2E]/20 text-[#FF5C7C]"
                  : "border-white/15 bg-black/30 text-secondary hover:text-foreground",
              )}
            >
              Custom
            </button>
          </div>

          {amountMode === "custom" ? (
            <Field label={`Custom amount (min $${settings.min_custom})`} htmlFor="tip-custom">
              <input
                id="tip-custom"
                inputMode="decimal"
                className={inputClass}
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                placeholder="1.00"
                autoFocus
              />
            </Field>
          ) : null}

          <Field label="Name (optional)" htmlFor="tip-name">
            <input
              id="tip-name"
              className={inputClass}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Anonymous"
              maxLength={80}
            />
          </Field>

          <Field label="Message (optional, max 200)" htmlFor="tip-message">
            <textarea
              id="tip-message"
              className={inputClass + " min-h-[4.5rem] resize-y"}
              value={message}
              onChange={(event) => setMessage(event.target.value.slice(0, 200))}
              maxLength={200}
              placeholder="Keep going…"
            />
            <p className="mt-1 text-[11px] text-muted">{message.length}/200</p>
          </Field>

          <label className="flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[#E11D2E]"
              checked={shoutout}
              onChange={(event) => setShoutout(event.target.checked)}
            />
            <span>
              <span className="font-semibold text-foreground">Public shoutout</span>
              <span className="mt-0.5 block text-xs text-muted">Off by default. Owner can hide shoutouts later.</span>
            </span>
          </label>

          {error ? <Banner tone="error">{error}</Banner> : null}
          {note ? <Banner tone="ok">{note}</Banner> : null}

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="submit" className={cx(primaryButton, "cta-sheen flex-1")} disabled={pending}>
              <span className="cta-sheen-label">
                {pending
                  ? "Starting…"
                  : `Tip · ${money(amountMode === "custom" ? Number(custom) || 0 : preset)}`}
              </span>
            </button>
            <button type="button" className={cx(ghostButton, "flex-1")} disabled={pending} onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
    </Portal>
  );
}

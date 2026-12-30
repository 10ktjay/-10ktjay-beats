"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_STUDIO_CONFIG, publicStudioConfig, type StudioPublicConfig } from "@/lib/studio/config";

export const FALLBACK_STUDIO_CONFIG = publicStudioConfig(DEFAULT_STUDIO_CONFIG, 0);

let cached: Promise<StudioPublicConfig> | null = null;

export function fetchStudioConfig() {
  cached ??= fetch("/api/studio/config")
    .then((res) => res.json())
    .then((data: { ok?: boolean; config?: StudioPublicConfig }) => {
      if (!data?.ok || !data.config) throw new Error("config");
      return data.config;
    })
    .catch(() => {
      cached = null;
      return FALLBACK_STUDIO_CONFIG;
    });
  return cached;
}

export function useStudioConfig() {
  const [config, setConfig] = useState<StudioPublicConfig>(FALLBACK_STUDIO_CONFIG);
  useEffect(() => {
    let active = true;
    void fetchStudioConfig().then((next) => {
      if (active) setConfig(next);
    });
    return () => {
      active = false;
    };
  }, []);
  return config;
}

const noop = () => () => {};

/** False while hydrating, so auth state resolved earlier elsewhere cannot cause a mismatch. */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

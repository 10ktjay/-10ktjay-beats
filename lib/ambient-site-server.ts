import { connection } from "next/server";
import {
  AMBIENT_VOLUME_DEFAULT,
  clampAmbientVolume,
  type AmbientBedPrefs,
} from "@/lib/ambient-bed";
import { loadSettings } from "@/lib/owner-cms-server";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_AMBIENT_PLAYBACK: AmbientBedPrefs = {
  enabled: false,
  volume: AMBIENT_VOLUME_DEFAULT,
};

/** Site-wide Jazz/Blues bed prefs. Missing or unreadable settings stay off. */
export async function loadAmbientPlaybackPrefs(): Promise<AmbientBedPrefs> {
  await connection();
  const admin = createAdminClient();
  if (!admin) return DEFAULT_AMBIENT_PLAYBACK;
  try {
    const settings = await loadSettings(admin);
    return {
      enabled: Boolean(settings.ambient_enabled),
      volume: clampAmbientVolume(settings.ambient_volume ?? AMBIENT_VOLUME_DEFAULT),
    };
  } catch {
    return DEFAULT_AMBIENT_PLAYBACK;
  }
}

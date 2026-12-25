import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { VaultShop } from "@/components/vault-shop";
import { BRAND_NAME } from "@/lib/brand";
import { fetchPublishedReleases } from "@/lib/supabase/studio";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Vault",
  description: `Beat leases, beat tapes, DJ mixes, and vault releases from ${BRAND_NAME}.`,
};

export default function VaultPage() {
  return (
    <Suspense fallback={<VaultFallback />}>
      <VaultReleases />
    </Suspense>
  );
}

async function VaultReleases() {
  const releases = await loadReleases();
  return <VaultShop releases={releases} />;
}

function VaultFallback() {
  return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted">Loading vault…</div>;
}

async function loadReleases() {
  await connection();
  // User-scoped client so RLS tier policies apply — never service-role for public vault listing.
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return [];
  try {
    const releases = await fetchPublishedReleases(client);
    // Redact storage keys from the RSC payload (signed playback is a separate gated path).
    return releases.map((release) => ({
      ...release,
      tracks: release.tracks.map((track) => ({ ...track, r2AudioKey: null })),
    }));
  } catch (err) {
    console.info("Vault releases fetch skipped:", err instanceof Error ? err.message : err);
    return [];
  }
}

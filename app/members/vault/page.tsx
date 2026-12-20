import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { VaultView } from "@/components/vault-view";
import { fetchPublishedReleases } from "@/lib/supabase/studio";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Member Vault",
  description: "Beat tapes, DJ mixes, and locked Insider / VIP downloads from 10K UNDERGROUNDMIX.",
};

export default function MembersVaultPage() {
  return (
    <Suspense fallback={<VaultFallback />}>
      <VaultReleases />
    </Suspense>
  );
}

async function VaultReleases() {
  const releases = await loadReleases();
  return <VaultView releases={releases} />;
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
    return releases.map((release) => ({
      ...release,
      tracks: release.tracks.map((track) => ({ ...track, r2AudioKey: null })),
    }));
  } catch (err) {
    console.info("Vault releases fetch skipped:", err instanceof Error ? err.message : err);
    return [];
  }
}

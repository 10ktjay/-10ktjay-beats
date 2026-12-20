import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { VaultView } from "@/components/vault-view";
import { fetchPublishedReleases } from "@/lib/supabase/studio";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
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
  const client = createServiceRoleClient() ?? createAdminClient() ?? (await createClientOrNull());
  if (!client) return [];
  try {
    return await fetchPublishedReleases(client);
  } catch (err) {
    console.info("Vault releases fetch skipped:", err instanceof Error ? err.message : err);
    return [];
  }
}

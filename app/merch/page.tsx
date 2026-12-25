import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { MerchView } from "@/components/merch-view";
import { BRAND_NAME } from "@/lib/brand";
import { MERCH_SELECT, mapMerchRow, type MerchItem } from "@/lib/merch";
import { createClientOrNull } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Merch",
  description: `Official merch from ${BRAND_NAME}.`,
};

export default function MerchPage() {
  return (
    <Suspense fallback={<MerchFallback />}>
      <MerchItems />
    </Suspense>
  );
}

function MerchFallback() {
  return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted">Loading merch…</div>;
}

async function MerchItems() {
  const items = await loadActiveMerch();
  return <MerchView items={items} />;
}

async function loadActiveMerch(): Promise<MerchItem[]> {
  await connection();
  const client = await createClientOrNull();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from("merch_items")
      .select(MERCH_SELECT)
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map((row) => mapMerchRow(row as Record<string, unknown>));
  } catch (err) {
    console.info("Merch fetch skipped:", err instanceof Error ? err.message : err);
    return [];
  }
}

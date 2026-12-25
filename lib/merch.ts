export type MerchItem = {
  id: string;
  title: string;
  price: number;
  image_url: string | null;
  description: string | null;
  active: boolean;
  created_at?: string;
  updated_at?: string;
};

export function mapMerchRow(row: Record<string, unknown>): MerchItem {
  const price = Number(row.price ?? 0);
  return {
    id: String(row.id),
    title: String(row.title ?? "").trim() || "Merch item",
    price: Number.isFinite(price) ? Math.round(price * 100) / 100 : 0,
    image_url: typeof row.image_url === "string" && row.image_url.trim() ? row.image_url.trim() : null,
    description:
      typeof row.description === "string" && row.description.trim() ? row.description.trim() : null,
    active: row.active !== false,
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

export function isBasicBeatLeaseLine(line: string) {
  return /beat\s*lease/i.test(line) && /basic/i.test(line);
}

/** Storefront copy for the Complete Bundle, even if live CMS still has the old name. */
export function presentBundlePackage<T extends { id: string; name: string; summary: string; includes: string[] }>(
  pkg: T,
): T {
  if (pkg.id !== "remote-drop") return pkg;
  return {
    ...pkg,
    name: "Complete Bundle",
    summary: pkg.summary.replace(/beat lease,\s*/i, "").replace(/\s{2,}/g, " ").trim(),
    includes: pkg.includes.filter((line) => !isBasicBeatLeaseLine(line)),
  };
}

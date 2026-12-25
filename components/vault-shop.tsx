"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BeatsCatalog } from "@/components/beats-catalog";
import { VaultView } from "@/components/vault-view";
import { cx } from "@/lib/format";
import type { VaultRelease } from "@/lib/vault";

export function VaultShop({ releases = [] }: { releases?: VaultRelease[] }) {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "vault" ? "vault" : "beats";

  return (
    <div>
      <div className="relative z-30 border-b border-white/[0.08] bg-[#070709]/45 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-3 py-2 md:px-4" role="tablist" aria-label="Vault filters">
          <Link
            href="/vault?tab=beats"
            role="tab"
            aria-selected={tab === "beats"}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
              tab === "beats"
                ? "border-[#C81D48]/50 bg-[#C81D48] text-white shadow-[0_0_16px_rgba(158,16,50,0.3)]"
                : "border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:border-[#C81D48]/35 hover:text-[#F8FAFC]",
            )}
          >
            Beats
          </Link>
          <Link
            href="/vault?tab=vault"
            role="tab"
            aria-selected={tab === "vault"}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
              tab === "vault"
                ? "border-[#C81D48]/50 bg-[#C81D48] text-white shadow-[0_0_16px_rgba(158,16,50,0.3)]"
                : "border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:border-[#C81D48]/35 hover:text-[#F8FAFC]",
            )}
          >
            Vault
          </Link>
        </div>
      </div>
      {tab === "vault" ? <VaultView releases={releases} /> : <BeatsCatalog />}
    </div>
  );
}

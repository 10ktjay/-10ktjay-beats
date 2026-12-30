import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LegalShell } from "@/components/legal-shell";
import { AgreementBody } from "@/components/studio/agreement-body";
import { STUDIO_TZ } from "@/lib/studio/calendar";
import { AGREEMENT_TITLE } from "@/lib/studio/config";
import { loadAgreementVersion, loadPublicAgreement } from "@/lib/studio/server-config";

export const metadata: Metadata = {
  title: AGREEMENT_TITLE,
  description: "Terms for mixing, mastering, video, and podcast editing bookings at 10K UNDERGROUNDMIX.",
};

type Props = { searchParams: Promise<{ v?: string | string[] }> };

async function Agreement({ searchParams }: Props) {
  await connection();
  const { v } = await searchParams;
  const current = await loadPublicAgreement();
  const wanted = typeof v === "string" ? v : "";
  const agreement = (wanted && wanted !== current.version ? await loadAgreementVersion(wanted) : null) ?? current;
  const effective = new Intl.DateTimeFormat("en-US", { timeZone: STUDIO_TZ, dateStyle: "long" }).format(new Date(agreement.effectiveAt));
  return (
    <LegalShell eyebrow="Legal" title={agreement.title} lede={`Version ${agreement.version} · Effective ${effective}`}>
      {agreement.version !== current.version ? (
        <p className="rounded-xl border border-white/15 p-3">
          This is an earlier version.{" "}
          <Link href="/agreement" className="text-gold hover:underline">Read the current version ({current.version})</Link>
        </p>
      ) : null}
      <div className="border-t border-line pt-6">
        <AgreementBody body={agreement.body} />
      </div>
    </LegalShell>
  );
}

export default function AgreementPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted">Loading agreement…</p>}>
      <Agreement searchParams={searchParams} />
    </Suspense>
  );
}

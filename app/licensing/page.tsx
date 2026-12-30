import { ContactEmailLink, PolicyText } from "@/components/studio/contact-email";
import type { Metadata } from "next";
import { PRODUCER_CREDIT } from "@/lib/brand";
import { LegalBlock, LegalShell } from "@/components/legal-shell";
import { LicenseComparison } from "@/components/license-comparison";

export const metadata: Metadata = {
  title: "Licensing",
  description: "Basic, Premium, and Exclusive beat license terms for 10K UNDERGROUNDMIX.",
};

export default function LicensingPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Beat licenses"
      lede="Read the tier you are buying before you check the agreement in the cart. Each tier lists advance/lease fee, master royalty points, publishing split, and required credit. This is studio policy for the store, not legal advice. Last updated December 18, 2026."
    >
      <LicenseComparison variant="legal" />
      <LegalBlock id="basic" title="Basic Lease — MP3 — $39.99">
        <p>You receive an untagged MP3 of one instrumental for one new song.</p>
        <p>
          Advance / lease fee: $39.99. Master royalty / points: 0% on non-exclusive leases (producer retains the
          instrumental master). Publishing split: 50% writer’s share to 10KTJay / 50% to artist, adjustable for
          co-producers. Required credit: “{PRODUCER_CREDIT}”.
        </p>
        <p>
          The lease is non-exclusive. Distribution is capped at the usage limits shown at checkout (streams, downloads,
          videos). You may not resell the beat, register a conflicting content-ID claim against the instrumental, or call
          the beat exclusive.
        </p>
        <p>The license lasts for that one song. 10K UNDERGROUNDMIX keeps the copyright in the instrumental and can keep selling leases.</p>
      </LegalBlock>
      <LegalBlock id="premium" title="Premium Lease — WAV + Stems — $129.99">
        <p>
          You receive an untagged 24-bit WAV, an untagged MP3, and tracked-out stems of one instrumental for one new
          song. WAV and stems import cleanly into Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, and
          Cubase. Site MP3 previews are for auditioning only.
        </p>
        <p>
          Advance / lease fee: $129.99. Master royalty / points: 0% on non-exclusive leases. Publishing split: 50%
          writer’s share to 10KTJay / 50% to artist (adjustable for co-producers). Required credit: “{PRODUCER_CREDIT}”.
        </p>
        <p>Stems are for mixing that one song. They are not a sample pack.</p>
      </LegalBlock>
      <LegalBlock id="exclusive" title="Exclusive Rights — $750.00">
        <p>
          You receive MP3, 24-bit WAV, and tracked-out stems, plus the exclusive right to use the instrumental on new
          recordings. Files are Pro Tools–ready. After payment clears, the beat is removed from the public store and no
          new leases are sold.
        </p>
        <p>
          Advance / exclusive license fee: $750. Outright copyright buyouts are not the default. Master royalty / points
          and any share of net receipts are custom-negotiated in a signed producer agreement. Publishing split starts at
          50% writer’s share to 10KTJay / 50% to artist unless a separate agreement says otherwise. Required credit: “
          {PRODUCER_CREDIT}”.
        </p>
        <p>
          Label-ready needs (custom producer agreement, SoundExchange LOD, or prior-lease clearance) go to{" "}
          <ContactEmailLink className="text-gold hover:underline" />
          .
        </p>
        <p>Songs already released under an earlier non-exclusive lease may stay up.</p>
      </LegalBlock>
      <LegalBlock title="Studio video add-ons">
        <p>
          Video clips on the Book Me page: Single Video Clip ($25, rush +$15), 6-Clip Pack ($120, rush +$15 — save $30 vs
          $25 singles), 20-Clip Pack ($350, rush +$40 — save $150), Visualizer / Lyric Video ($175), and Video Editing
          ($225). The Complete Release Bundle is $650 (7–14 days — full mix + master, 1 client-footage video edit, and 5
          clips). They use client-supplied footage and links only. Beat licenses do not include on-location filming or
          music video shoots.
        </p>
      </LegalBlock>
      <LegalBlock title="Mixing, mastering &amp; podcast packages">
        <p>
          Intermediate Studio: Mastering Only ($75), Vocal Mix ($150), Full Mix Only ($200), Full Mix + Master ($275),
          Queue Skip ($30), Full Review ($150), and 10-Track Album Mix &amp; Master ($2,000, +$200 per additional track)
          book on /book. Same-project 3-Track Packs (Mastering $190, Vocal Mix $380, Full Mix $510, Full Mix + Master
          $700) and 5-Track EPs (Mastering $300, Vocal Mix $600, Full Mix $800, Full Mix + Master $1,100) redeem within
          30 days. Podcast Editing (up to 5–10 business days): Audio cleanup + mastering ($60 / $100 / $150), Video edit
          ($125 / $200 / $300), and Audio + Video bundles ($165 save $20 / $270 save $30 / $405 save $45). Packages
          include 2–3 revisions. Queue Skip ($30.00) is priority intake and does not shorten the turnaround clock. Rush
          Turnaround is a separate add-on: +$50.00 on qualifying tiers. Full Album rush is +$350.00. Extra revision is
          +$25. A mandatory 50% non-refundable deposit is required, or pay in full. <PolicyText kind="deposit" />{" "}
          <PolicyText kind="balance" />
        </p>
      </LegalBlock>
      <LegalBlock title="Questions">
        <p>
          License questions go to{" "}
          <ContactEmailLink className="text-gold hover:underline" />
          .
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

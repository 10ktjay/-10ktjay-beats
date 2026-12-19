import type { Metadata } from "next";
import { STUDIO_EMAIL } from "@/lib/catalog";
import { PRODUCER_CREDIT } from "@/lib/brand";
import { LegalBlock, LegalShell } from "@/components/legal-shell";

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
      <LegalBlock id="basic" title="Basic Lease — MP3 — $29.99">
        <p>You receive an untagged MP3 of one instrumental for one new song.</p>
        <p>
          Advance / lease fee: $29.99. Master royalty / points: 0% on non-exclusive leases (producer retains the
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
      <LegalBlock id="premium" title="Premium Lease — WAV + Stems — $99.99">
        <p>
          You receive an untagged 24-bit WAV, an untagged MP3, and tracked-out stems of one instrumental for one new
          song. WAV and stems import cleanly into Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, and
          Cubase. Site MP3 previews are for auditioning only.
        </p>
        <p>
          Advance / lease fee: $99.99. Master royalty / points: 0% on non-exclusive leases. Publishing split: 50%
          writer’s share to 10KTJay / 50% to artist (adjustable for co-producers). Required credit: “{PRODUCER_CREDIT}”.
        </p>
        <p>Stems are for mixing that one song. They are not a sample pack.</p>
      </LegalBlock>
      <LegalBlock id="exclusive" title="Exclusive Rights — $499.00">
        <p>
          You receive MP3, 24-bit WAV, and tracked-out stems, plus the exclusive right to use the instrumental on new
          recordings. Files are Pro Tools–ready. After payment clears, the beat is removed from the public store and no
          new leases are sold.
        </p>
        <p>
          Advance / exclusive license fee: $499. Outright copyright buyouts are not the default. Master royalty / points
          and any share of net receipts are custom-negotiated in a signed producer agreement. Publishing split starts at
          50% writer’s share to 10KTJay / 50% to artist unless a separate agreement says otherwise. Required credit: “
          {PRODUCER_CREDIT}”.
        </p>
        <p>
          Label-ready needs (custom producer agreement, SoundExchange LOD, or prior-lease clearance) go to{" "}
          <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
            {STUDIO_EMAIL}
          </a>
          .
        </p>
        <p>Songs already released under an earlier non-exclusive lease may stay up.</p>
      </LegalBlock>
      <LegalBlock title="Studio video add-ons">
        <p>
          Short-Form Clips, Visualizer / Lyric Video, and Video Editing &amp; Color Grade are separate remote studio
          services booked on the Book Me page. They use client-supplied footage and links only. Beat licenses do not
          include on-location filming or music video shoots.
        </p>
      </LegalBlock>
      <LegalBlock title="Questions">
        <p>
          License questions go to{" "}
          <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
            {STUDIO_EMAIL}
          </a>
          .
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

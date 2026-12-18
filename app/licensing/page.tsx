import type { Metadata } from "next";
import { STUDIO_EMAIL } from "@/lib/catalog";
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
      lede="Read the tier you are buying before you check the agreement in the cart. This is studio policy for the store, not legal advice. Last updated December 17, 2026."
    >
      <LegalBlock id="basic" title="Basic Lease — MP3 — $29.99">
        <p>You receive an untagged MP3 of one instrumental for one new song.</p>
        <p>
          The lease is non-exclusive. Credit “Prod. 10K UNDERGROUNDMIX” on the song. Distribution is capped at 5,000 combined
          streams and downloads, plus one music video. You may not resell the beat, register a conflicting content-ID
          claim against the instrumental, or call the beat exclusive.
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
          The lease is still non-exclusive and still requires a “Prod. 10K UNDERGROUNDMIX” credit. Distribution is capped at
          100,000 combined streams and downloads. Radio, live shows, and one commercial release of that song are
          included. The same resale and content-ID limits from the Basic Lease apply.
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
          Credit is appreciated and not required. Distribution of the song that uses the beat is unlimited. This is an
          exclusive license to the instrumental, not a sale of 10K UNDERGROUNDMIX’s underlying producer publishing share, unless a
          separate agreement says otherwise.
        </p>
        <p>Songs already released under an earlier non-exclusive lease may stay up.</p>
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

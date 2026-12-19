import type { Metadata } from "next";
import Link from "next/link";
import { STUDIO_EMAIL } from "@/lib/catalog";
import { LegalBlock, LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Terms",
  description: "Terms of use for 10K UNDERGROUNDMIX.",
};

export default function TermsPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Terms of use"
      lede="These terms cover the 10K UNDERGROUNDMIX website, beat store, bookings, reactions, and memberships. Last updated December 17, 2026."
    >
      <LegalBlock title="Using the studio">
        <p>
          You may browse beats, request a mix, submit a song for Listen & React, and join a membership if you are able
          to enter a contract. Do not upload audio you do not have permission to share.
        </p>
        <p>
          Beat licenses are described on the <Link href="/licensing">licensing page</Link>. A lease or exclusive is
          not final until payment clears and the files are delivered. This local build does not charge a card.
        </p>
      </LegalBlock>
      <LegalBlock title="Bookings and memberships">
        <p>
          Mixing &amp; mastering (including Full Album Mix &amp; Master), Short-Form Clip tiers, Visualizer / Lyric
          Video, Video Editing &amp; Color Grade, and the Complete Remote Drop Bundle are flat rate, with an optional
          rush fee. A 50% deposit holds the date. Pay in full is available at booking. Video services are remote-only:
          you supply footage and links — 10K UNDERGROUNDMIX does not provide on-location filming or music video shoots.
          Membership prices and Discord roles are listed on the members page and renew monthly until canceled.
        </p>
      </LegalBlock>
      <LegalBlock title="Listen & React">
        <p>
          A public submission can be played on stream and can place a city-level pin on the live map. A private
          submission stays off the map and is answered by email only. You can withdraw a public pin by writing{" "}
          {STUDIO_EMAIL}.
        </p>
      </LegalBlock>
      <LegalBlock title="Contact">
        <p>
          Questions about these terms go to{" "}
          <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
            {STUDIO_EMAIL}
          </a>
          .
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

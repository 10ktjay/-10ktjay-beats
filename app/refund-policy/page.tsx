import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmailLink, ContactEmailText, PolicyText } from "@/components/studio/contact-email";
import { LegalBlock, LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Refund Policy",
  description: "Refund policy for beats, mixes, and bookings at 10K UNDERGROUNDMIX.",
};

export default function RefundPolicyPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Refund policy"
      lede="Digital files leave the building quickly, so the windows below are short and specific. Last updated December 30, 2026."
    >
      <LegalBlock title="Beat leases">
        <p>
          Basic and Premium leases are final once the files are delivered, because a copy can be kept. If a file is
          corrupt or not the beat you bought, email <ContactEmailText /> within 24 hours and the studio will replace the
          file or refund that lease.
        </p>
      </LegalBlock>
      <LegalBlock title="Exclusive Rights">
        <p>
          An exclusive can be refunded only before the beat is marked sold and the files are sent. After delivery, the
          beat has been pulled from the store and the sale stands, aside from a corrupt-file replacement.
        </p>
      </LegalBlock>
      <LegalBlock title="Studio bookings">
        <p>
          A 50% deposit is required for every Mixing &amp; Mastering (including 10-Track Album Mix &amp; Master), Video Clip,
          Visualizer / Lyric Video, Video Editing, Complete Release Bundle, and Podcast Editing booking. Pay in full is optional.
        </p>
        <p><PolicyText kind="deposit" /></p>
        <p><PolicyText kind="balance" /></p>
        <p>
          If you pay in full, the first 50% is treated as the deposit and is equally non-refundable. The unearned half is
          returned if you cancel at least 72 hours before the booked date and work has not started. Rush fees are
          refundable when the studio misses the rush window. Video bookings use client footage only and do not include
          on-location filming. See the{" "}
          <Link className="text-gold hover:underline" href="/agreement">10K Underground Studio Service Agreement</Link>.
        </p>
      </LegalBlock>
      <LegalBlock title="Community">
        <p>
          Community tiers bill on Patreon. Patreon also has a free option — you do not need a paid membership to join or
          participate. Cancel paid tiers there. This site does not sell paid memberships. Discord roles follow
          Patreon.
        </p>
      </LegalBlock>
      <LegalBlock title="How to ask">
        <p>
          Write{" "}
          <ContactEmailLink className="text-gold hover:underline" />{" "}
          with the project title, the email you booked with, and what you need replaced or refunded.
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

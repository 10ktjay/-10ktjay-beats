import type { Metadata } from "next";
import { STUDIO_EMAIL } from "@/lib/catalog";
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
      lede="Digital files leave the building quickly, so the windows below are short and specific. Last updated December 17, 2026."
    >
      <LegalBlock title="Beat leases">
        <p>
          Basic and Premium leases are final once the files are delivered, because a copy can be kept. If a file is
          corrupt or not the beat you bought, email {STUDIO_EMAIL} within 24 hours and the studio will replace the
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
          A 50% deposit holds the booking date for Mixing &amp; Mastering (including Full Album Mix &amp; Master),
          Video Clip tiers, Visualizer / Lyric Video, Video Editing, and the Complete Video Clip Drop
          Bundle. The deposit is refundable if you cancel at least 72 hours before the booked date. Inside that window
          the deposit covers the held time. Pay-in-full follows the same cancel window, and the unearned half is returned
          if work has not started. Rush fees are refundable when the studio misses the rush window. Video bookings use
          client footage only and do not include on-location filming.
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
          <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
            {STUDIO_EMAIL}
          </a>{" "}
          with the project title, the email you booked with, and what you need replaced or refunded.
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

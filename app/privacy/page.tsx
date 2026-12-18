import type { Metadata } from "next";
import { STUDIO_EMAIL } from "@/lib/catalog";
import { LegalBlock, LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Privacy policy for 10KTJay Beats & Studio.",
};

export default function PrivacyPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Privacy"
      lede="What this studio site collects, and what this local build does with it. Last updated December 17, 2026."
    >
      <LegalBlock title="What you can send us">
        <p>
          The beat offer asks for an email. Bookings ask for your name, email, project title, dates, notes, and either
          a file or a link. Listen & React asks for an artist name, track, genre, city-level location, a short bio, a
          social handle, and a song. Private feedback also asks for an email. Do not send a street address.
        </p>
      </LegalBlock>
      <LegalBlock title="This local build">
        <p>
          The API routes acknowledge the request and do not write it to a database. Uploaded files are not stored.
          The exit offer uses session storage so the popup shows once per browser session. The cart and audio player
          live in memory and clear when you close the tab.
        </p>
      </LegalBlock>
      <LegalBlock title="When the studio keys are connected">
        <p>
          The .env.example file names the planned processors: Supabase for records, Cloudflare R2 for audio files,
          Resend for email, and Stripe for payments. Those services would receive only what the related feature needs.
          We do not sell personal information.
        </p>
      </LegalBlock>
      <LegalBlock title="Contact">
        <p>
          Privacy requests go to{" "}
          <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
            {STUDIO_EMAIL}
          </a>
          .
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

import type { Metadata } from "next";
import { LegalBlock, LegalShell } from "@/components/legal-shell";

const DMCA_AGENT_EMAIL = "10ktjaymusic@gmail.com";

export const metadata: Metadata = {
  title: "DMCA",
  description: "DMCA safe harbor notice, takedown instructions, and counter-notice process for 10K UNDERGROUNDMIX.",
};

export default function DmcaPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="DMCA Safe Harbor"
      lede="10K UNDERGROUNDMIX respects intellectual property rights and responds to valid notices under the Digital Millennium Copyright Act (17 U.S.C. § 512). Last updated December 18, 2026."
    >
      <LegalBlock title="Designated DMCA agent">
        <p>
          Copyright complaints and takedown notices for material hosted or linked through this site should be sent to
          our designated agent:
        </p>
        <p>
          <span className="font-semibold text-foreground">Designated Agent</span>
          <br />
          10K UNDERGROUNDMIX / 10KTJay
          <br />
          Email:{" "}
          <a className="text-gold hover:underline" href={`mailto:${DMCA_AGENT_EMAIL}`}>
            {DMCA_AGENT_EMAIL}
          </a>
        </p>
        <p>
          Use the subject line <span className="text-foreground">“DMCA Takedown Notice”</span> so the request is
          routed quickly.
        </p>
      </LegalBlock>

      <LegalBlock title="Takedown notice requirements">
        <p>A complete notice under 17 U.S.C. § 512(c)(3) must include all of the following:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Identification of the copyrighted work claimed to have been infringed (or a representative list if
            multiple works are covered by one notice).
          </li>
          <li>
            Identification of the material that is claimed to be infringing, and information reasonably sufficient to
            permit us to locate it — including the specific URL(s) on 10kundergroundmix / this site.
          </li>
          <li>
            Your contact information: name, mailing address, telephone number, and email address.
          </li>
          <li>
            A statement that you have a good-faith belief that use of the material in the manner complained of is not
            authorized by the copyright owner, its agent, or the law.
          </li>
          <li>
            A statement that the information in the notification is accurate, and under penalty of perjury, that you
            are the copyright owner or authorized to act on behalf of the owner.
          </li>
          <li>A physical or electronic signature of the copyright owner or authorized agent.</li>
        </ol>
        <p>
          Incomplete notices may delay action. We may share the notice with the uploader so they can respond.
        </p>
      </LegalBlock>

      <LegalBlock title="What happens after a valid notice">
        <p>
          When a notice substantially complies with § 512(c)(3), we will act expeditiously to remove or disable access
          to the allegedly infringing material, and we will make a good-faith effort to notify the subscriber or
          uploader who provided it.
        </p>
      </LegalBlock>

      <LegalBlock title="Counter-notice process">
        <p>
          If your material was removed or disabled and you believe the removal was a mistake or misidentification, you
          may send a counter-notification to{" "}
          <a className="text-gold hover:underline" href={`mailto:${DMCA_AGENT_EMAIL}`}>
            {DMCA_AGENT_EMAIL}
          </a>{" "}
          that includes:
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Your physical or electronic signature.</li>
          <li>
            Identification of the material that was removed or disabled and the location where it appeared before
            removal.
          </li>
          <li>
            A statement under penalty of perjury that you have a good-faith belief the material was removed or disabled
            as a result of mistake or misidentification.
          </li>
          <li>
            Your name, address, and telephone number, and a statement that you consent to the jurisdiction of the
            federal district court for your address (or any judicial district where 10K UNDERGROUNDMIX may be found if
            you are outside the United States), and that you will accept service of process from the person who filed
            the original notice or their agent.
          </li>
        </ol>
        <p>
          Upon receipt of a valid counter-notice, we may restore the material in approximately 10–14 business days
          unless the original complainant files a court action seeking to restrain the alleged infringement.
        </p>
      </LegalBlock>

      <LegalBlock title="Repeat-infringer policy">
        <p>
          In appropriate circumstances, 10K UNDERGROUNDMIX terminates accounts and access privileges of users who are
          repeat infringers. We may also remove content, suspend Listen & React or booking access, or refuse service
          where we reasonably believe abuse or willful infringement is occurring.
        </p>
      </LegalBlock>

      <LegalBlock title="Misrepresentation">
        <p>
          Under 17 U.S.C. § 512(f), any person who knowingly materially misrepresents that material is infringing — or
          was removed by mistake — may be liable for damages, including costs and attorneys’ fees.
        </p>
      </LegalBlock>
    </LegalShell>
  );
}

import {
  BRAND_NAME,
  BRAND_TAGLINE,
  PRODUCER_NAME,
  STUDIO_EMAIL,
  SUPPORT_EMAIL,
} from "@/lib/brand";
import { LICENSES } from "@/lib/catalog";
import { getConfiguredSiteUrl } from "@/lib/site-url";

/** Sitewide Organization + WebSite + OfferCatalog JSON-LD for the beat store. */
export function SiteJsonLd() {
  const base = getConfiguredSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "MusicGroup",
        "@id": `${base}/#organization`,
        name: BRAND_NAME,
        alternateName: PRODUCER_NAME,
        url: base,
        email: STUDIO_EMAIL,
        description: BRAND_TAGLINE,
        logo: `${base}/brand/logo-full.png`,
        image: `${base}/brand/logo-full.png`,
        sameAs: [],
        contactPoint: [
          {
            "@type": "ContactPoint",
            contactType: "customer support",
            email: SUPPORT_EMAIL,
          },
          {
            "@type": "ContactPoint",
            contactType: "sales",
            email: STUDIO_EMAIL,
          },
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: base,
        name: BRAND_NAME,
        description: BRAND_TAGLINE,
        publisher: { "@id": `${base}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${base}/?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "OfferCatalog",
        "@id": `${base}/#licenses`,
        name: "Beat license tiers",
        url: `${base}/licensing`,
        itemListElement: LICENSES.map((license, index) => ({
          "@type": "Offer",
          position: index + 1,
          name: license.name,
          description: license.blurb,
          url: `${base}/licensing#${license.id}`,
          price: license.price.toFixed(2),
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          category: license.detail,
        })),
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      }}
    />
  );
}

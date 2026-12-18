import Link from "next/link";
import { SOCIALS, STUDIO_EMAIL } from "@/lib/catalog";

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/licensing", label: "Licensing" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refund-policy", label: "Refund Policy" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-panel">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-display text-lg font-semibold text-foreground">10KTJay Beats & Studio</p>
            <p className="mt-1 text-sm text-muted">Type beats, mixes, and live reactions.</p>
          </div>
          <a href={`mailto:${STUDIO_EMAIL}`} className="text-sm text-gold hover:underline">
            {STUDIO_EMAIL}
          </a>
        </div>
        <ul className="flex flex-wrap gap-2">
          {SOCIALS.map((social) => (
            <li key={social.label}>
              <a
                href={social.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex rounded-md border border-line bg-background px-3 py-1.5 text-sm text-secondary transition hover:text-foreground"
              >
                {social.label}
              </a>
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
          <li>
            <a href="#contact" className="transition hover:text-foreground">
              Contact Us
            </a>
          </li>
          {LEGAL.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="transition hover:text-foreground">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

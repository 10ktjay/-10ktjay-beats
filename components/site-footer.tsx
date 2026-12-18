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
    <footer className="border-t border-white/[0.08]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-display text-xl font-semibold text-foreground">10KTJay Beats & Studio</p>
            <p className="mt-1 text-sm text-muted">Type beats, mixes, and live reactions.</p>
          </div>
          <a href={`mailto:${STUDIO_EMAIL}`} className="text-sm text-accent transition hover:text-amber">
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
                className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-sm text-foreground transition-all duration-200 hover:border-accent/70 active:scale-[0.98]"
              >
                {social.label}
              </a>
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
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

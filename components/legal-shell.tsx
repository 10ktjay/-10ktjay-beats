import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function LegalShell({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <BrandLogo
        variant="compact"
        href="/"
        className="mb-8 w-[10rem] sm:w-[12rem]"
        imgClassName="object-contain object-left"
        priority
      />
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{eyebrow}</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-secondary">{lede}</p>
      <div className="mt-8 space-y-8 text-sm leading-7 text-secondary">{children}</div>
      <p className="mt-10 text-sm text-muted">
        <Link href="/" className="text-gold hover:underline">
          Back to the beat store
        </Link>
      </p>
    </article>
  );
}

export function LegalBlock({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-line pt-6">
      <h2 className="font-display text-xl font-semibold text-foreground">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

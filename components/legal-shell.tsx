import type { ReactNode } from "react";
import Link from "next/link";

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
    <article className="mx-auto max-w-3xl px-4 py-12">
      <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{eyebrow}</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="mt-4 text-sm leading-6 text-white/50">{lede}</p>
      <div className="mt-8 space-y-8 text-sm leading-7 text-white/50">{children}</div>
      <p className="mt-10 text-sm text-muted">
        <Link href="/" className="text-accent transition hover:text-amber">
          Back to the beat store
        </Link>
      </p>
    </article>
  );
}

export function LegalBlock({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id}>
      <h2 className="font-display text-2xl font-semibold text-foreground">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

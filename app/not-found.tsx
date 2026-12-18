import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">404</p>
      <h1 className="mt-3 font-display text-4xl font-semibold">That page is not in the session.</h1>
      <Link href="/" className="mt-6 inline-flex rounded-full bg-accent px-4 py-2 text-sm font-semibold text-ink transition-all hover:bg-amber active:scale-[0.98]">
        Back to beats
      </Link>
    </div>
  );
}

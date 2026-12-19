import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">404</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">That page is not in the session.</h1>
      <Link
        href="/"
        className="btn-crimson mt-6 inline-flex rounded-full px-4 py-2 text-sm font-semibold"
      >
        Back to beats
      </Link>
    </div>
  );
}

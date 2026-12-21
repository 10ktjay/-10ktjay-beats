"use client";

import { useEffect } from "react";
import Link from "next/link";
import { primaryButton, ghostButton } from "@/components/ui";

export default function ReactPageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[/react]", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-xs font-semibold tracking-wide text-gold uppercase">Reactions</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-foreground">This page couldn’t load</h1>
      <p className="mt-3 text-sm text-secondary">
        Something went wrong loading the map or feed. You can retry or open another tab of the hub.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button type="button" className={primaryButton} onClick={() => reset()}>
          Try again
        </button>
        <Link href="/react?tab=feed" className={ghostButton}>
          Feed & Map
        </Link>
        <Link href="/react" className={ghostButton}>
          Submit
        </Link>
      </div>
    </div>
  );
}

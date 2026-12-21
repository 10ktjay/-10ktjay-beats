"use client";

import { useRouter } from "next/navigation";
import { cx } from "@/lib/format";

export function AccountBackButton({ className }: { className?: string }) {
  const router = useRouter();

  function onBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  }

  return (
    <button
      type="button"
      onClick={onBack}
      aria-label="Go back"
      className={cx(
        "glass-soft inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium text-secondary shadow-[0_0_20px_rgba(0,0,0,0.28)] transition hover:text-white",
        className,
      )}
    >
      <span aria-hidden="true" className="text-base leading-none">
        ←
      </span>
      <span>Back</span>
    </button>
  );
}

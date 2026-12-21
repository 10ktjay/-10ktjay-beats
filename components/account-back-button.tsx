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
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0D0D0D]/90 px-3.5 py-1.5 text-sm font-medium text-[#CBD5E1] shadow-[0_0_20px_rgba(0,0,0,0.28)] backdrop-blur-xl transition hover:border-[#E11D2E]/50 hover:bg-[#0D0D0D] hover:text-[#E11D2E]",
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

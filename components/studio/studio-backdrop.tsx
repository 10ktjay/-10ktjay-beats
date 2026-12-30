import type { ReactNode } from "react";

export function StudioBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="book-studio-page">
      <div className="book-studio-page-bg" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/book-studio-bg.jpg" alt="" className="book-studio-page-bg-img" />
        <div className="book-studio-page-overlay" />
        <div className="absolute inset-0 bg-black/40" />
      </div>
      <div className="book-studio-page-content">{children}</div>
    </div>
  );
}

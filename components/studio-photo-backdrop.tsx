"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/format";

export { STUDIO_IMAGES } from "@/lib/studio-images";

/** Subtle studio photo behind glass cards and headlines. Missing files keep the obsidian fallback. */
export function StudioPhotoBackdrop({
  src,
  hoverZoom = false,
  fadeOnScroll = false,
  parallax = false,
  className,
}: {
  src: string;
  hoverZoom?: boolean;
  fadeOnScroll?: boolean;
  parallax?: boolean;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fadeOnScroll || reduce) {
      node.classList.add("is-visible");
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) node.classList.add("is-visible");
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [fadeOnScroll]);

  useEffect(() => {
    if (!parallax) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = window.matchMedia("(min-width: 768px)");
    const update = () => {
      const img = imgRef.current;
      if (!img) return;
      if (reduce.matches || !desktop.matches) {
        img.style.transform = "";
        return;
      }
      const node = rootRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const mid = window.innerHeight / 2;
      const shift = ((mid - rect.top) / Math.max(window.innerHeight, 1)) * 18;
      img.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(1.08)`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [parallax, failed]);

  return (
    <div
      ref={rootRef}
      className={cx(
        "studio-photo-backdrop",
        hoverZoom && "is-hover-zoom",
        fadeOnScroll && "is-fade-scroll",
        className,
      )}
      aria-hidden="true"
    >
      {failed ? (
        <div className="studio-photo-fallback" />
      ) : (
        // Decorative background; onError swaps to the obsidian fallback.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={src}
          alt=""
          className="studio-photo-img"
          onError={() => setFailed(true)}
        />
      )}
      <div className="studio-photo-overlay" />
    </div>
  );
}

export function StudioHeaderShell({
  src,
  children,
  className,
  card = false,
}: {
  src: string;
  children: ReactNode;
  className?: string;
  card?: boolean;
}) {
  return (
    <div className={cx("studio-header-shell relative overflow-hidden rounded-2xl px-3 py-3 sm:px-4", card && "studio-header-card", className)}>
      <StudioPhotoBackdrop src={src} hoverZoom={card} fadeOnScroll parallax />
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}

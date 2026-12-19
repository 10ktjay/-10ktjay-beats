import Image from "next/image";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { cx } from "@/lib/format";

type BrandLogoProps = {
  variant?: "compact" | "full";
  href?: string | null;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
};

const SIZES = {
  compact: { width: 220, height: 220 },
  full: { width: 280, height: 280 },
} as const;

export function BrandLogo({
  variant = "compact",
  href = "/",
  className,
  imgClassName,
  priority = false,
}: BrandLogoProps) {
  const src = variant === "full" ? "/brand/logo-full.png" : "/brand/logo-compact.png";
  const size = SIZES[variant];
  const image = (
    <Image
      src={src}
      alt={BRAND_NAME}
      width={size.width}
      height={size.height}
      priority={priority}
      className={cx("h-auto w-full object-contain", imgClassName)}
    />
  );

  if (href === null) {
    return <div className={cx("block", className)}>{image}</div>;
  }

  return (
    <Link href={href} className={cx("block shrink-0", className)} aria-label={BRAND_NAME}>
      {image}
    </Link>
  );
}

import { cx, money, moneyClassName } from "@/lib/format";
import type { PricedAmount } from "@/lib/pricing";

/** Strikethrough regular + live sale amount when an unexpired master sale applies. */
export function SalePrice({
  priced,
  className,
  amountClassName,
  strikeClassName,
  showLabel = true,
}: {
  priced: PricedAmount;
  className?: string;
  amountClassName?: string;
  strikeClassName?: string;
  showLabel?: boolean;
}) {
  const amountLabel = priced.amount === 0 ? "Free" : money(priced.amount);

  if (!priced.onSale) {
    return <span className={cx(moneyClassName, amountClassName, className)}>{amountLabel}</span>;
  }

  return (
    <span className={cx("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", moneyClassName, className)}>
      <span className={cx("text-muted line-through decoration-white/35", strikeClassName)}>
        {money(priced.regular)}
      </span>
      <span className={cx("font-semibold text-[#E11D2E]", amountClassName)}>{amountLabel}</span>
      {showLabel && priced.label ? (
        <span className="micro-label text-[0.6875rem] tracking-[0.14em] text-[#E11D2E]">{priced.label}</span>
      ) : null}
    </span>
  );
}

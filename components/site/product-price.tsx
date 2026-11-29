import { cn, formatEUR, saleOf } from "@/lib/format";
import type { Product } from "@/lib/types";

/** Цена с намаление: новата (в теракота) + старата зачертана. Без намаление — само цената. */
export function ProductPrice({
  product,
  size = "sm",
  className,
}: {
  product: Pick<Product, "price" | "compare_at_price">;
  size?: "sm" | "lg";
  className?: string;
}) {
  const sale = saleOf(product);
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-2 tabular-nums", size === "lg" ? "text-2xl" : "text-[15px]", className)}>
      <span className={cn(sale ? "font-medium text-terracotta" : "text-espresso")}>{formatEUR(product.price)}</span>
      {sale && (
        <>
          <s className={cn("text-espresso-soft decoration-1", size === "lg" ? "text-lg" : "text-[13px]")} aria-label={`Стара цена ${formatEUR(sale.was)}`}>
            {formatEUR(sale.was)}
          </s>
          {size === "lg" && (
            <span className="rounded-sm bg-terracotta px-2 py-0.5 text-sm font-medium text-cream">−{sale.percent}%</span>
          )}
        </>
      )}
    </p>
  );
}

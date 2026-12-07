import { CircleAlert } from "lucide-react";

import { formatPrice } from "@/lib/format";
import type { OrderPricing } from "@/lib/orders/presentation";
import { cn } from "@/lib/utils";

interface OrderPricingSummaryProps {
  pricing: OrderPricing;
  compact?: boolean;
  className?: string;
}

function money(value: number | null): string {
  return value === null ? "Unavailable" : formatPrice(value);
}

/**
 * Renders the store's tax, shipping, and total alongside a calculated item
 * subtotal. The subtotal is always labelled as calculated; the store total
 * remains authoritative, and a visible note appears if they do not reconcile.
 */
export function OrderPricingSummary({
  pricing,
  compact = false,
  className,
}: OrderPricingSummaryProps) {
  const mismatch = pricing.componentsKnown && !pricing.reconciled;

  return (
    <div className={cn("space-y-2", className)}>
      <dl
        className={cn(
          "grid gap-x-6 gap-y-2 text-sm",
          compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2",
        )}
      >
        <div>
          <dt className="text-xs text-muted-foreground">
            Items subtotal (calculated)
          </dt>
          <dd className="mt-0.5 font-medium text-forest">
            {money(pricing.subtotal)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Shipping</dt>
          <dd className="mt-0.5 font-medium text-forest">
            {money(pricing.shipping)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Tax</dt>
          <dd className="mt-0.5 font-medium text-forest">
            {money(pricing.tax)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Order total</dt>
          <dd className="mt-0.5 font-semibold text-forest">
            {money(pricing.total)}
          </dd>
        </div>
      </dl>

      {mismatch ? (
        <p
          role="note"
          className="flex items-start gap-2 rounded-2xl border border-terracotta/20 bg-terracotta/5 px-3 py-2 text-xs leading-relaxed text-forest/75"
        >
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-3.5 shrink-0 text-terracotta"
          />
          <span>
            The calculated line totals do not reconcile with the store&apos;s
            order total. The order total shown is the store&apos;s authoritative
            amount.
          </span>
        </p>
      ) : null}
    </div>
  );
}

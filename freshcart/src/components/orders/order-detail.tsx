import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  MapPin,
  PackageOpen,
  Truck,
} from "lucide-react";

import { OrderPricingSummary } from "@/components/orders/order-pricing-summary";
import { ProductImage } from "@/components/shared/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import {
  buildOrderPricing,
  deliveryStatusLabel,
  formatOrderDate,
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/lib/orders/presentation";
import type { Order } from "@/types/api";

function paymentStatusVariant(
  order: Order,
): "default" | "secondary" | "outline" {
  if (order.paymentMethodType === "cash") return "secondary";
  if (order.paymentMethodType === "card" && order.isPaid === true) {
    return "default";
  }
  return "outline";
}

function deliveryVariant(order: Order): "default" | "outline" {
  return order.isDelivered === true ? "default" : "outline";
}

function PaymentMethodIcon({ method }: { method: string }) {
  return method === "Cash on delivery" ? (
    <Banknote aria-hidden className="size-4" />
  ) : (
    <CreditCard aria-hidden className="size-4" />
  );
}

/**
 * Server-rendered order detail. It displays only the authenticated user's own
 * order (selected from the session-scoped list by the page) and never includes
 * the order's user email or any upstream token data.
 */
export function OrderDetail({ order }: { order: Order }) {
  const pricing = buildOrderPricing(order);
  const method = paymentMethodLabel(order);
  const status = paymentStatusLabel(order);
  const delivery = deliveryStatusLabel(order);
  const shipping = order.shippingAddress;
  const unitLabel = pricing.itemCount === 1 ? "unit" : "units";

  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Button
            asChild
            variant="ghost"
            className="-ml-3 h-9 rounded-full px-3"
          >
            <Link href="/allorders" prefetch={false}>
              <ArrowLeft aria-hidden className="size-4" />
              Back to orders
            </Link>
          </Button>

          <p className="mt-6 text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Order details
          </p>
          <h1 className="mt-3 break-all font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            {order._id}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-forest/75">
            Placed {formatOrderDate(order.createdAt)}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section
          aria-labelledby="order-status-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <h2
            id="order-status-heading"
            className="font-heading text-xl font-semibold text-forest"
          >
            Order status
          </h2>
          <dl className="mt-4 grid gap-5 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Payment method</dt>
              <dd className="mt-1.5">
                <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
                  <PaymentMethodIcon method={method} />
                  {method}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Payment status</dt>
              <dd className="mt-1.5">
                <Badge
                  variant={paymentStatusVariant(order)}
                  className="px-2.5 py-1"
                >
                  {status}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Delivery</dt>
              <dd className="mt-1.5">
                <Badge
                  variant={deliveryVariant(order)}
                  className="gap-1.5 px-2.5 py-1"
                >
                  <Truck aria-hidden className="size-3.5" />
                  {delivery}
                </Badge>
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="order-items-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="order-items-heading"
              className="font-heading text-xl font-semibold text-forest"
            >
              Items
            </h2>
            <p className="text-sm text-muted-foreground">
              {pricing.itemCount} {unitLabel}
            </p>
          </div>

          {pricing.lines.length > 0 ? (
            <ul className="mt-4 divide-y divide-border/70">
              {pricing.lines.map((line) => (
                <li key={line.key} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <ProductImage
                    src={line.image}
                    alt={line.title}
                    sizes="(min-width: 640px) 96px, 80px"
                    className="size-20 shrink-0 rounded-2xl sm:size-24"
                    imageClassName="p-2"
                  />

                  <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      {line.productHref ? (
                        <Link
                          href={line.productHref}
                          prefetch={false}
                          className="font-medium text-forest underline-offset-4 transition-colors hover:text-terracotta hover:underline"
                        >
                          {line.title}
                        </Link>
                      ) : (
                        <p className="font-medium text-forest">{line.title}</p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Quantity{" "}
                        {line.quantity > 0 ? line.quantity : "unavailable"}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-medium text-forest">
                        {line.lineTotal !== null
                          ? formatPrice(line.lineTotal)
                          : "Unavailable"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {line.unitPrice !== null
                          ? `${formatPrice(line.unitPrice)} each`
                          : "Unit price unavailable"}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
              <PackageOpen aria-hidden className="mt-0.5 size-4 shrink-0" />
              The store did not return any line items for this order.
            </p>
          )}
        </section>

        <section
          aria-labelledby="order-payment-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <h2
            id="order-payment-heading"
            className="font-heading text-xl font-semibold text-forest"
          >
            Payment summary
          </h2>
          <OrderPricingSummary pricing={pricing} className="mt-4" />
        </section>

        <section
          aria-labelledby="order-address-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-forest">
              <MapPin aria-hidden className="size-5" />
            </span>
            <div>
              <h2
                id="order-address-heading"
                className="font-heading text-xl font-semibold text-forest"
              >
                Shipping address
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This is the address recorded with the order.
              </p>
            </div>
          </div>

          {shipping ? (
            <address className="mt-4 not-italic text-sm leading-relaxed text-forest/80">
              {shipping.name ? (
                <p className="font-medium text-forest">{shipping.name}</p>
              ) : null}
              <p>{shipping.details}</p>
              <p>
                {shipping.city}
                {shipping.postalCode ? ` ${shipping.postalCode}` : ""}
              </p>
              {shipping.phone ? <p>{shipping.phone}</p> : null}
            </address>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No shipping address was returned for this order.
            </p>
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link href="/allorders" prefetch={false}>
              Back to orders
            </Link>
          </Button>
          <Button asChild variant="ghost" className="h-11 rounded-full px-5">
            <Link href="/products" prefetch={false}>
              Continue shopping
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { OrderDetail } from "@/components/orders/order-detail";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { getSession } from "@/lib/auth/session";
import { toSafeLog } from "@/lib/logging/safe-error";
import {
  findOwnedOrder,
  isOrderId,
} from "@/lib/orders/presentation";
import { getSessionOrders } from "@/lib/orders/server";
import type { Order } from "@/types/api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order details",
  description:
    "Review the items, payment, and delivery details of your FreshCart order.",
  robots: { index: false, follow: false },
};

interface OrderDetailPageProps {
  params: Promise<{ id: string }>;
}

function loginHref(orderId: string): string {
  return `/login?next=${encodeURIComponent(`/allorders/${orderId}`)}`;
}

/**
 * A failed order-list read is an availability problem, not a missing order, so
 * it must never be rendered as a 404. The retry link performs a full navigation
 * so the Server Component is executed again.
 */
function OrderLoadError({ orderId }: { orderId: string }) {
  return (
    <main id="main-content">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <Button
          asChild
          variant="ghost"
          className="-ml-3 h-9 rounded-full px-3"
        >
          <Link href="/allorders" prefetch={false}>
            Back to orders
          </Link>
        </Button>
        <ErrorState
          className="mt-6"
          title="This order is taking a moment"
          description="We couldn't load your order history just now. This is a read failure, not proof that an order is missing. Try again in a moment."
          action={
            <Button asChild className="h-11 rounded-full px-5">
              <a href={`/allorders/${encodeURIComponent(orderId)}`}>
                Try again
              </a>
            </Button>
          }
        />
      </div>
    </main>
  );
}

export default async function OrderDetailPage({
  params,
}: OrderDetailPageProps) {
  const { id } = await params;

  // A malformed id can never identify one of the signed-in user's orders.
  if (!isOrderId(id)) notFound();

  const session = await getSession();
  if (!session) redirect(loginHref(id));

  let orders: Order[];

  try {
    // The upstream order-detail endpoint has no observed ownership check. The
    // session-scoped list is the only safe source of order data.
    orders = await getSessionOrders(session.token, session.user.id);
  } catch (error) {
    // The protected layout already verified the session; if the upstream now
    // rejects it, send the user through login rather than showing a read error.
    if (error instanceof ApiError && error.status === 401) {
      redirect(loginHref(id));
    }

    console.error("[order-detail] Order list unavailable", toSafeLog(error));
    return <OrderLoadError orderId={id} />;
  }

  // The list is already ownership-filtered, and this lookup re-checks ownership.
  // Malformed, missing, and another user's ids all produce the same 404.
  const order = findOwnedOrder(orders, id, session.user.id);
  if (!order) notFound();

  return <OrderDetail order={order} />;
}

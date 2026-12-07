import Link from "next/link";
import { PackageX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function OrderNotFound() {
  return (
    <main
      id="main-content"
      className="grid min-h-[60vh] place-items-center px-4 py-16 sm:px-6 lg:px-8"
    >
      <div className="max-w-md text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-secondary text-forest">
          <PackageX aria-hidden className="size-7" />
        </span>
        <p className="mt-6 text-sm font-semibold tracking-[0.18em] text-terracotta uppercase">
          Order not found
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-forest">
          We couldn&apos;t find that order.
        </h1>
        <p className="mt-4 text-muted-foreground">
          It may not exist, or it may belong to a different account. For your
          privacy, we don&apos;t say which.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild className="h-11 rounded-full px-5">
            <Link href="/allorders" prefetch={false}>
              Back to your orders
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-11 rounded-full px-5"
          >
            <Link href="/products" prefetch={false}>
              Browse products
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

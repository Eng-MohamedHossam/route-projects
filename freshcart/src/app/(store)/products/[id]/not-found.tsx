import Link from "next/link";
import { PackageX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ProductNotFound() {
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
          Product not found
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-forest">
          We couldn&apos;t find that product.
        </h1>
        <p className="mt-4 text-muted-foreground">
          It may have been removed from the catalogue, or the link may be
          incorrect. Let&apos;s get you back to the shelves.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild className="h-11 px-6">
            <Link href="/products" prefetch={false}>
              Browse products
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 px-6">
            <Link href="/categories" prefetch={false}>
              Browse categories
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

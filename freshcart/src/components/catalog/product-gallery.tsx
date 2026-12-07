"use client";

import { useState } from "react";

import { ProductImage } from "@/components/shared/product-image";
import { cn } from "@/lib/utils";

interface ProductGalleryProps {
  images: string[];
  title: string;
}

export function ProductGallery({ images, title }: ProductGalleryProps) {
  const gallery = Array.from(new Set(images.filter(Boolean)));
  const [active, setActive] = useState(0);
  const current = gallery[active] ?? gallery[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-[2rem] border border-border/70 bg-sand">
        <ProductImage
          src={current}
          alt={title}
          sizes="(min-width: 1024px) 45vw, 100vw"
          priority
          className="aspect-square w-full"
          imageClassName="p-8 sm:p-12"
        />
      </div>

      {gallery.length > 1 ? (
        <div className="grid grid-cols-5 gap-2 sm:gap-3">
          {gallery.map((image, index) => (
            <button
              key={`${image}-${index}`}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`View image ${index + 1} of ${gallery.length}`}
              aria-pressed={index === active}
              className={cn(
                "overflow-hidden rounded-2xl border bg-sand transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
                index === active
                  ? "border-terracotta ring-2 ring-terracotta/20"
                  : "border-border/70 hover:border-terracotta/40",
              )}
            >
              <ProductImage
                src={image}
                alt={`${title} — image ${index + 1}`}
                sizes="(min-width: 640px) 15vw, 22vw"
                className="aspect-square w-full"
                imageClassName="p-2"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

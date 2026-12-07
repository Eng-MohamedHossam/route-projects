"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageOff } from "lucide-react";

import { cn } from "@/lib/utils";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  fit?: "contain" | "cover";
  className?: string;
  imageClassName?: string;
}

/**
 * Remote catalogue images can fail (missing asset, network, upstream change).
 * This small client island swaps to a styled placeholder instead of leaving a
 * broken image, while `fill` + a fixed aspect ratio prevent layout shift.
 */
export function ProductImage({
  src,
  alt,
  sizes,
  priority = false,
  fit = "contain",
  className,
  imageClassName,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const canRender = Boolean(src) && !failed;

  return (
    <div className={cn("relative overflow-hidden bg-sand", className)}>
      {canRender ? (
        <Image
          src={src as string}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className={cn(
            "transition-transform duration-500 ease-out",
            fit === "cover" ? "object-cover" : "object-contain",
            imageClassName,
          )}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          role="img"
          aria-label={`${alt} — image unavailable`}
          className="flex size-full flex-col items-center justify-center gap-2 bg-[radial-gradient(circle_at_30%_20%,var(--cream),var(--sand)_70%)] text-forest/45"
        >
          <ImageOff aria-hidden className="size-7" />
          <span className="px-4 text-center text-[0.6rem] font-semibold tracking-[0.2em] uppercase">
            Image coming soon
          </span>
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { ShoppingBasket } from "lucide-react";

import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  variant?: "default" | "inverse";
}

export function Logo({ className, variant = "default" }: LogoProps) {
  const inverse = variant === "inverse";

  return (
    <Link
      href="/"
      aria-label="FreshCart home"
      className={cn("group inline-flex items-center gap-2.5", className)}
    >
      <span
        className={cn(
          "grid size-10 place-items-center rounded-2xl shadow-sm transition-colors duration-300",
          inverse
            ? "bg-cream text-forest group-hover:bg-terracotta group-hover:text-terracotta-foreground"
            : "bg-primary text-primary-foreground group-hover:bg-terracotta group-hover:text-terracotta-foreground",
        )}
      >
        <ShoppingBasket aria-hidden className="size-5" />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-heading text-[1.35rem] font-semibold tracking-tight",
            inverse ? "text-cream" : "text-forest",
          )}
        >
          FreshCart
        </span>
        <span
          className={cn(
            "mt-1 text-[0.6rem] font-semibold tracking-[0.28em] uppercase",
            inverse ? "text-cream/55" : "text-muted-foreground",
          )}
        >
          Route market
        </span>
      </span>
    </Link>
  );
}

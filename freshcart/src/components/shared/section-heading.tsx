import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { label: string; href: string };
  align?: "left" | "center";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = "left",
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between",
        align === "center" && "sm:flex-col sm:items-center",
        className,
      )}
    >
      <div
        className={cn(
          "max-w-2xl",
          align === "center" && "mx-auto text-center",
        )}
      >
        {eyebrow ? (
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>

      {action ? (
        <Link
          href={action.href}
          prefetch={false}
          className="group inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-forest transition-colors hover:text-terracotta"
        >
          {action.label}
          <span className="grid size-7 place-items-center rounded-full border border-border bg-card transition-colors group-hover:border-terracotta/40 group-hover:bg-terracotta group-hover:text-terracotta-foreground">
            <ArrowUpRight aria-hidden className="size-3.5" />
          </span>
        </Link>
      ) : null}
    </div>
  );
}

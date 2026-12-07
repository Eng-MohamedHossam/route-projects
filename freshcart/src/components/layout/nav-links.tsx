"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Products" },
  { href: "/categories", label: "Categories" },
  { href: "/brands", label: "Brands" },
] as const;

interface NavLinksProps {
  className?: string;
  vertical?: boolean;
}

export function NavLinks({ className, vertical = false }: NavLinksProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className={cn("flex", className)}>
      <ul
        className={cn(
          "flex items-center gap-1",
          vertical && "w-full flex-col items-stretch gap-1",
        )}
      >
        {links.map((link) => {
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname === link.href ||
                pathname.startsWith(`${link.href}/`);

          return (
            <li key={link.href}>
              <Link
                href={link.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-full px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  vertical && "justify-between px-4 py-3 text-base",
                  active
                    ? "bg-secondary text-forest"
                    : "text-muted-foreground hover:bg-muted hover:text-forest",
                )}
              >
                {link.label}
                {vertical ? (
                  <span aria-hidden className="text-border">
                    →
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

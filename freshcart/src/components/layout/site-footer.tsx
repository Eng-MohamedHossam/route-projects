import Link from "next/link";
import { Leaf, ShieldCheck, Sparkles } from "lucide-react";

import { Logo } from "@/components/layout/logo";

const shopLinks = [
  { href: "/products", label: "All products" },
  { href: "/categories", label: "Categories" },
  { href: "/brands", label: "Brands" },
] as const;

const accountLinks = [
  { href: "/login", label: "Sign in" },
  { href: "/wishlist", label: "Wishlist" },
  { href: "/cart", label: "Cart" },
] as const;

const promises = [
  {
    icon: Sparkles,
    title: "Real catalogue",
    description: "Products, categories and brands straight from the API.",
  },
  {
    icon: ShieldCheck,
    title: "Secure sessions",
    description: "HttpOnly cookies and server-side verification.",
  },
  {
    icon: Leaf,
    title: "Thoughtful picks",
    description: "A calmer way to browse everyday essentials.",
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-forest text-cream">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 sm:gap-12 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-5">
            <Logo variant="inverse" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-cream/65">
              A warm, modern storefront for the Route E-Commerce catalogue.
              Browse real products across tech, fashion, beauty and home — with
              clear EGP pricing and no noise.
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              <span className="rounded-full border border-cream/15 px-3 py-1.5 text-[0.65rem] font-semibold tracking-[0.14em] text-cream/70 uppercase">
                Next.js
              </span>
              <span className="rounded-full border border-cream/15 px-3 py-1.5 text-[0.65rem] font-semibold tracking-[0.14em] text-cream/70 uppercase">
                Route API
              </span>
              <span className="rounded-full border border-cream/15 px-3 py-1.5 text-[0.65rem] font-semibold tracking-[0.14em] text-cream/70 uppercase">
                EGP pricing
              </span>
            </div>
          </div>

          <nav aria-label="Shop" className="lg:col-span-2">
            <h2 className="text-[0.65rem] font-semibold tracking-[0.24em] text-cream/45 uppercase">
              Shop
            </h2>
            <ul className="mt-4 space-y-3">
              {shopLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    prefetch={false}
                    className="text-sm text-cream/75 transition-colors hover:text-cream"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Account" className="lg:col-span-2">
            <h2 className="text-[0.65rem] font-semibold tracking-[0.24em] text-cream/45 uppercase">
              Account
            </h2>
            <ul className="mt-4 space-y-3">
              {accountLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    prefetch={false}
                    className="text-sm text-cream/75 transition-colors hover:text-cream"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="sm:col-span-2 lg:col-span-3">
            <h2 className="text-[0.65rem] font-semibold tracking-[0.24em] text-cream/45 uppercase">
              Why FreshCart
            </h2>
            <ul className="mt-4 space-y-4">
              {promises.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-cream/10 text-[#e8b27a]">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-cream">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-cream/55">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-cream/10 pt-6 text-xs text-cream/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} FreshCart. All rights reserved.</p>
          <p>Built with Next.js and the Route E-Commerce API.</p>
        </div>
      </div>
    </footer>
  );
}

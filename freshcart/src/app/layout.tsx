import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";

import { SiteFooter } from "@/components/layout/site-footer";
import { env } from "@/lib/config/env";
import { cn } from "@/lib/utils";

import { Providers } from "./providers";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: env.APP_URL ? new URL(env.APP_URL) : undefined,
  title: {
    default: "FreshCart — Everyday essentials, thoughtfully picked",
    template: "%s · FreshCart",
  },
  description:
    "FreshCart is a modern storefront for electronics, fashion, beauty and home essentials. Browse the catalogue, build a cart, and check out securely.",
  applicationName: "FreshCart",
  keywords: ["FreshCart", "online shopping", "electronics", "fashion", "home"],
  openGraph: {
    type: "website",
    siteName: "FreshCart",
    title: "FreshCart — Everyday essentials, thoughtfully picked",
    description:
      "Browse electronics, fashion, beauty and home essentials, then check out securely.",
  },
};

export const viewport: Viewport = {
  themeColor: "#123d2e",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn(fraunces.variable, manrope.variable)}
      suppressHydrationWarning
    >
      <body className="flex min-h-dvh flex-col bg-background font-sans">
        <Providers>
          <div className="flex-1">{children}</div>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}

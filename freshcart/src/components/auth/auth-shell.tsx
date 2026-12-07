import { Leaf, ShieldCheck, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

const highlights = [
  {
    icon: ShieldCheck,
    title: "Verified sessions",
    description: "Your identity is checked with the store service on every request.",
  },
  {
    icon: Leaf,
    title: "A calmer account",
    description: "Update your details, change your password, and sign out securely.",
  },
] as const;

interface AuthShellProps {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared frame for login, registration, and password recovery screens.
 * The editorial panel is decorative and hidden on small screens.
 */
export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  className,
}: AuthShellProps) {
  return (
    <main
      id="main-content"
      className={cn(
        "relative overflow-hidden bg-[radial-gradient(circle_at_top_right,var(--sand),transparent_45%)]",
        className,
      )}
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16 lg:px-8 lg:py-20">
        <aside className="relative hidden overflow-hidden rounded-[2.25rem] bg-forest p-10 text-cream lg:block">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-[radial-gradient(circle_at_center,rgb(247_243_232/0.16),transparent_70%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-28 -left-16 size-80 rounded-full bg-[radial-gradient(circle_at_center,rgb(185_72_28/0.32),transparent_70%)]"
          />

          <div className="relative">
            <p className="inline-flex items-center gap-2 text-[0.68rem] font-semibold tracking-[0.24em] text-[#e8b27a] uppercase">
              <Sparkles aria-hidden className="size-3.5" />
              FreshCart account
            </p>
            <h2 className="mt-5 max-w-sm font-heading text-4xl leading-tight font-semibold tracking-tight">
              Your pantry, your picks, one quiet place.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream/75">
              Sign in to keep your account details and saved essentials close,
              without the noise of a dozen open tabs.
            </p>

            <ul className="mt-10 space-y-5">
              {highlights.map(({ icon: Icon, title: itemTitle, description: itemDescription }) => (
                <li key={itemTitle} className="flex gap-3">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-cream/10 text-[#e8b27a]">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{itemTitle}</p>
                    <p className="mt-1 text-xs leading-relaxed text-cream/70">
                      {itemDescription}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="mx-auto w-full max-w-md">
          <div className="rounded-[2rem] border border-border/80 bg-card p-6 shadow-[0_30px_80px_-60px_rgb(18_33_27/0.55)] sm:p-8">
            <p className="text-[0.68rem] font-semibold tracking-[0.22em] text-terracotta uppercase">
              {eyebrow}
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-forest">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>

            <div className="mt-8">{children}</div>
          </div>

          <p className="mt-5 text-center text-xs leading-relaxed text-muted-foreground">
            Sessions are kept in a secure HttpOnly cookie and verified
            server-side.
          </p>
        </section>
      </div>
    </main>
  );
}

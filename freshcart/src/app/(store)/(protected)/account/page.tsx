import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { AddressBook } from "@/components/account/address-book";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { LogoutButton } from "@/components/auth/logout-button";
import { ProfileForm } from "@/components/auth/profile-form";
import { Badge } from "@/components/ui/badge";
import { getSession } from "@/lib/auth/session";
import { initialsOf } from "@/lib/format";

export const metadata: Metadata = {
  title: "Your account",
  description:
    "Manage your FreshCart account details, saved addresses, and security settings.",
};

export default async function AccountPage() {
  const session = await getSession();

  if (!session) redirect("/login?next=/account");

  const { user } = session;

  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Your account
          </p>

          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span
                aria-hidden
                className="grid size-16 shrink-0 place-items-center rounded-3xl bg-forest text-lg font-bold text-cream"
              >
                {initialsOf(user.name)}
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
                  {user.name}
                </h1>
                <p className="mt-1 truncate text-sm text-muted-foreground">
                  {user.email ?? "Signed in with FreshCart"}
                </p>
              </div>
            </div>

            <Badge
              variant="secondary"
              className="w-fit rounded-full px-3 py-1 text-[0.7rem] font-semibold tracking-wide capitalize"
            >
              <ShieldCheck aria-hidden className="size-3.5" />
              {user.role} account
            </Badge>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-8">
        <section
          aria-labelledby="profile-heading"
          className="rounded-[2rem] border border-border/80 bg-card p-6 sm:p-8"
        >
          <h2
            id="profile-heading"
            className="font-heading text-2xl font-semibold tracking-tight text-forest"
          >
            Profile details
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Keep your name, email, and phone number up to date. Your identity is
            always verified from the session, not from these display fields.
          </p>

          <div className="mt-7">
            <ProfileForm user={user} />
          </div>

          {!user.email ? (
            <p className="mt-5 rounded-2xl bg-secondary/70 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
              The API did not return an email for this session. You can add one
              above; it is used as display metadata only.
            </p>
          ) : null}
        </section>

        <div className="space-y-6">
          <section
            id="password"
            aria-labelledby="password-heading"
            className="scroll-mt-28 rounded-[2rem] border border-border/80 bg-card p-6 sm:p-8"
          >
            <h2
              id="password-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-forest"
            >
              Change password
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Choose a new password. Your session is refreshed automatically
              after the change.
            </p>

            <div className="mt-6">
              <ChangePasswordForm />
            </div>
          </section>

          <section
            aria-labelledby="session-heading"
            className="rounded-[2rem] border border-border/80 bg-card p-6 sm:p-8"
          >
            <h2
              id="session-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-forest"
            >
              Session
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Signing out clears the secure session cookie on this device.
            </p>

            <LogoutButton className="mt-6 w-full" label="Sign out of FreshCart" />
          </section>
        </div>
      </div>

      <section
        id="addresses"
        aria-labelledby="addresses-heading"
        className="mx-auto max-w-5xl scroll-mt-28 px-4 pb-10 sm:px-6 lg:px-8"
      >
        <div className="rounded-[2rem] border border-border/80 bg-card p-6 sm:p-8">
          <h2
            id="addresses-heading"
            className="font-heading text-2xl font-semibold tracking-tight text-forest"
          >
            Address book
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Add or remove the addresses you use at checkout. Saved addresses are
            shared with the checkout address picker.
          </p>

          <AddressBook />
        </div>
      </section>
    </main>
  );
}

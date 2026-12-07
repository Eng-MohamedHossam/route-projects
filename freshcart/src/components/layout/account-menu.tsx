"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Package,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiFetch } from "@/lib/api/browser-client";
import { initialsOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/types/api";

interface AccountMenuProps {
  user: SessionUser | null;
  className?: string;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Account";
}

export function AccountMenu({ user, className }: AccountMenuProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);

    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      queryClient.clear();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("We couldn't sign you out. Please try again.");
      setPending(false);
    }
  }

  if (!user) {
    return (
      <Link
        href="/login"
        prefetch={false}
        className={cn(
          "hidden h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-xs font-semibold whitespace-nowrap text-forest transition-colors hover:border-primary/30 hover:bg-secondary sm:inline-flex",
          className,
        )}
      >
        <UserRound aria-hidden className="size-4" />
        Sign in
      </Link>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Open account menu for ${user.name}`}
          className={cn(
            "flex h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-1.5 text-forest transition-colors hover:border-primary/30 hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 sm:pr-3",
            className,
          )}
        >
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-full bg-primary text-[0.65rem] font-bold text-primary-foreground"
          >
            {initialsOf(user.name)}
          </span>
          <span className="hidden max-w-28 truncate text-xs font-semibold xl:inline">
            {firstName(user.name)}
          </span>
          <ChevronDown
            aria-hidden
            className="hidden size-3.5 text-muted-foreground sm:block"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <span className="block truncate text-sm font-semibold text-forest">
            {user.name}
          </span>
          <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
            {user.email ?? "Signed in with FreshCart"}
          </span>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/account" prefetch={false}>
            <UserRound aria-hidden className="size-4" />
            Account overview
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/allorders" prefetch={false}>
            <Package aria-hidden className="size-4" />
            Your orders
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account#addresses" prefetch={false}>
            <MapPin aria-hidden className="size-4" />
            Address book
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account#password" prefetch={false}>
            <KeyRound aria-hidden className="size-4" />
            Change password
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          disabled={pending}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          {pending ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <LogOut aria-hidden className="size-4" />
          )}
          {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

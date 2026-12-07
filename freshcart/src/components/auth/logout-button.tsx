"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/browser-client";
import { cn } from "@/lib/utils";

interface LogoutButtonProps {
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  label?: string;
  onSignedOut?: () => void;
}

export function LogoutButton({
  className,
  variant = "outline",
  label = "Sign out",
  onSignedOut,
}: LogoutButtonProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);

    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      queryClient.clear();
      onSignedOut?.();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("We couldn't sign you out. Please try again.");
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      onClick={() => void signOut()}
      disabled={pending}
      className={cn("h-11 rounded-full px-5", className)}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Signing out…
        </>
      ) : (
        <>
          <LogOut aria-hidden className="size-4" />
          {label}
        </>
      )}
    </Button>
  );
}

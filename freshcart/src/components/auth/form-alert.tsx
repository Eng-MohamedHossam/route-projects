import { CircleAlert, CircleCheck } from "lucide-react";

import { cn } from "@/lib/utils";

interface FormAlertProps {
  variant?: "error" | "success";
  children: React.ReactNode;
  className?: string;
}

export function FormAlert({
  variant = "error",
  children,
  className,
}: FormAlertProps) {
  const Icon = variant === "error" ? CircleAlert : CircleCheck;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live="polite"
      className={cn(
        "flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-sm",
        variant === "error"
          ? "border-terracotta/25 bg-terracotta/5 text-terracotta"
          : "border-primary/20 bg-primary/5 text-forest",
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

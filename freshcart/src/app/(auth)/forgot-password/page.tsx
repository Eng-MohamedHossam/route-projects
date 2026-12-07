import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirects";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Request a password reset code for your FreshCart account.",
};

interface ForgotPasswordPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const session = await getSession();

  if (session) redirect(next);

  return (
    <AuthShell
      eyebrow="Password recovery"
      title="Forgot your password?"
      description="Enter your email and we'll send a time-limited reset code if an account exists for that address."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}

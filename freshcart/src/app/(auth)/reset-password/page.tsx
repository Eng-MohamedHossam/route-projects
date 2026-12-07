import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirects";

export const metadata: Metadata = {
  title: "Reset password",
  description: "Verify your reset code and choose a new FreshCart password.",
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ email?: string | string[]; next?: string | string[] }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const session = await getSession();

  if (session) redirect(next);

  const email = Array.isArray(params.email) ? params.email[0] : params.email;

  return (
    <AuthShell
      eyebrow="Password recovery"
      title="Reset your password"
      description="Verify the code from your email, then choose a new password. Reset codes expire, so use the newest one."
    >
      <ResetPasswordForm initialEmail={email ?? ""} />
    </AuthShell>
  );
}

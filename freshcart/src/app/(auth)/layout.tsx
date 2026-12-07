import { AuthHeader } from "@/components/layout/auth-header";

/**
 * Shared shell for /login, /register, /forgot-password, and /reset-password.
 * The storefront header is replaced by a minimal brand + "Back to store" bar.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <AuthHeader />
      {children}
    </>
  );
}

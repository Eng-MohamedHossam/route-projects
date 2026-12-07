import { NextResponse, type NextRequest } from "next/server";

import { PROTECTED_PREFIXES, TOKEN_COOKIE } from "@/lib/auth/constants";

function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Fast-path UX redirect. Cookie presence is not authentication: the protected
 * server layout and every protected BFF route re-verify the token upstream.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isProtectedPath(pathname)) return NextResponse.next();

  if (request.cookies.has(TOKEN_COOKIE)) {
    // Carry the exact requested path to the server-side protected layout. A
    // cookie can exist while the token is expired or invalid; the layout's
    // redirect still needs a safe return target.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-freshcart-path", `${pathname}${search}`);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${search}`);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/cart/:path*",
    "/wishlist/:path*",
    "/checkout/:path*",
    "/account/:path*",
    "/allorders/:path*",
  ],
};

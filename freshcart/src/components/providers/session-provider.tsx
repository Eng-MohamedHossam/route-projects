"use client";

import { createContext, useContext, type ReactNode } from "react";

interface SessionContextValue {
  isAuthenticated: boolean;
  /**
   * Opaque fingerprint of the server-verified session. It changes when the
   * token changes (login, logout, account switch, or replacement) and lets
   * client-local checkout state react to an authentication transition without
   * receiving the token or user id. It is never an authorization source.
   */
  sessionKey: string | null;
}

const SessionContext = createContext<SessionContextValue>({
  isAuthenticated: false,
  sessionKey: null,
});

/**
 * Client context for storefront interactivity. The token, user id, and display
 * metadata stay on the server; this is not an authorization source.
 */
export function SessionProvider({
  isAuthenticated,
  sessionKey,
  children,
}: SessionContextValue & { children: ReactNode }) {
  return (
    <SessionContext.Provider value={{ isAuthenticated, sessionKey }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}

"use client";

import { createContext, useContext, type ReactNode } from "react";

interface SessionContextValue {
  isAuthenticated: boolean;
}

const SessionContext = createContext<SessionContextValue>({
  isAuthenticated: false,
});

/**
 * Boolean-only client context for storefront interactivity. The token, user id,
 * and display metadata stay on the server; this is not an authorization source.
 */
export function SessionProvider({
  isAuthenticated,
  children,
}: SessionContextValue & { children: ReactNode }) {
  return (
    <SessionContext.Provider value={{ isAuthenticated }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}

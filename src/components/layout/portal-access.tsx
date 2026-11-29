"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { getStoredSession, isPortalRole, navigatePortal, sessionExpiresAt, signOut } from "@/lib/utils/session";

function readAccessToken(): string | null {
  const session = getStoredSession();
  return session && isPortalRole(session.clinic?.groupId) && sessionExpiresAt(session) > Date.now()
    ? session.accessToken
    : null;
}

function subscribe(onChange: () => void) {
  const session = getStoredSession();
  const expiry = session ? sessionExpiresAt(session) : 0;
  const timer = expiry > Date.now() ? window.setTimeout(onChange, expiry - Date.now() + 1) : undefined;
  window.addEventListener("focus", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function PortalAccess({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const token = useSyncExternalStore<string | null | undefined>(subscribe, readAccessToken, () => undefined);
  const hasRole = !adminOnly || getStoredSession()?.clinic?.groupId === "4";

  useEffect(() => {
    if (token === null) signOut();
    else if (token && !hasRole) navigatePortal("/dashboard");
  }, [token, hasRole]);

  return token && hasRole ? children : null;
}

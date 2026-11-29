"use client";

import { useEffect, useState, type ReactNode } from "react";
import { navigatePortal, saveSession, SESSION_KEY, sessionExpiresAt, signOut } from "@/lib/utils/session";
import type { StoredSession } from "@/lib/types/api";

export function PortalAccess({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let timer: number | undefined;
    const hide = () => setReady(false);
    window.addEventListener(SESSION_KEY, hide);

    async function authorize() {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store", signal: abort.signal });
        if (abort.signal.aborted) return;
        if (response.status === 401) {
          navigatePortal("/login");
          return;
        }
        if (!response.ok) throw new Error("Session unavailable");
        const session: StoredSession = await response.json();
        if (abort.signal.aborted) return;
        if (adminOnly && session.clinic?.groupId !== "4") {
          navigatePortal("/dashboard");
          return;
        }
        saveSession(session);
        timer = window.setTimeout(signOut, Math.max(0, sessionExpiresAt(session) - Date.now()));
        setReady(true);
      } catch {
        if (!abort.signal.aborted) setUnavailable(true);
      }
    }
    void authorize();
    return () => {
      abort.abort();
      window.clearTimeout(timer);
      window.removeEventListener(SESSION_KEY, hide);
    };
  }, [adminOnly]);

  if (unavailable) {
    return <button type="button" onClick={() => window.location.reload()}>↻</button>;
  }
  return ready ? children : null;
}

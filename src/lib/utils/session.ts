import type { StoredSession, ClinicInfo } from "@/lib/types/api";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export const SESSION_KEY = "vetapp-session-change";
export const DRAFT_STORAGE_PREFIX = "vetapp-encrypted-visit-";
let currentSession: StoredSession | null = null;
let logout: Promise<void> | undefined;

export function getStoredSession(): StoredSession | null {
  return currentSession;
}

export function getClinicZip(): string {
  return currentSession?.clinic?.zip ?? "";
}

export function getClinicInfo(): ClinicInfo | null {
  return currentSession?.clinic ?? null;
}

export function saveSession(session: StoredSession): void {
  currentSession = session;
}

export function isPortalRole(groupId: string | undefined): boolean {
  return groupId === "2" || groupId === "4" || groupId === "5";
}

export function sessionExpiresAt(session: StoredSession): number {
  return session.expiresAt;
}

export function cleanLegacyStorage(): void {
  try {
    for (const key of ["vetapp-session", "access_token", "refresh_token"]) localStorage.removeItem(key);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith("vetapp-visit-draft-")) localStorage.removeItem(key);
    }
  } catch {
    // Portal state remains available in memory if browser storage is disabled.
  }
}

export function notifySessionChanged(): void {
  try {
    localStorage.setItem(SESSION_KEY, crypto.randomUUID());
  } catch {
    // A storage event is only needed for other tabs.
  }
}

export function navigatePortal(href: "/login" | "/dashboard"): void {
  const prefix = window.location.pathname.split("/")[1];
  const locale = routing.locales.find((value) => value === prefix) ?? routing.defaultLocale;
  window.location.replace(getPathname({ locale, href }));
}

export function signOut(): void {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(DRAFT_STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage may be disabled on a shared workstation.
  }
  currentSession = null;
  window.dispatchEvent(new Event(SESSION_KEY));
  logout ??= fetch("/api/auth/logout", { method: "POST" }).catch(() => null).then(() => {
    notifySessionChanged();
    navigatePortal("/login");
  });
}

import type { StoredSession, ClinicInfo } from "@/lib/types/api";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { jwtDecode } from "./jwt";

export const SESSION_KEY = "vetapp-session";

export function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as StoredSession | null;
    return session && typeof session.accessToken === "string" && session.accessToken
      ? session
      : null;
  } catch {
    return null;
  }
}

export function getClinicZip(): string {
  const session = getStoredSession();
  return session?.clinic?.zip ?? "";
}

export function getClinicInfo(): ClinicInfo | null {
  const session = getStoredSession();
  return session?.clinic ?? null;
}

export function saveSession(session: StoredSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function isPortalRole(groupId: string | undefined): boolean {
  return groupId === "2" || groupId === "4";
}

export function sessionExpiresAt(session: StoredSession): number {
  const expiry = jwtDecode(session.accessToken).exp;
  return typeof expiry === "number" && Number.isFinite(expiry) ? expiry * 1000 : 0;
}

export function navigatePortal(href: "/login" | "/dashboard"): void {
  const prefix = window.location.pathname.split("/")[1];
  const locale = routing.locales.find((value) => value === prefix) ?? routing.defaultLocale;
  window.location.replace(getPathname({ locale, href }));
}

export function signOut(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  // Replace the document to dispose of cached protected queries and pending UI work.
  navigatePortal("/login");
}

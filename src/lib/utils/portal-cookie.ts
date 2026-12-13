import { NextRequest, NextResponse } from "next/server";
import { jwtDecode } from "./jwt";
import { isPortalRole } from "./session";
import type { StoredSession } from "@/lib/types/api";

export const PORTAL_COOKIE = "vetapp-portal";
const secure = process.env.NODE_ENV === "production";

export function portalSession(token: string): StoredSession | null {
  const claims = jwtDecode(token);
  const groupId = String(claims.group_id ?? "");
  if (!isPortalRole(groupId) || typeof claims.exp !== "number" ||
      claims.exp * 1000 <= Date.now() || typeof claims.sub !== "string") return null;
  return {
    expiresAt: claims.exp * 1000,
    user: { id: claims.sub },
    clinic: {
      zip: typeof claims.zip === "string" ? claims.zip : "",
      companyName: typeof claims.company_name === "string" ? claims.company_name : "",
      groupId,
    },
  };
}

export function setPortalCookie(response: NextResponse, token: string, expiresAt: number) {
  response.cookies.set(PORTAL_COOKIE, token, {
    httpOnly: true, secure, sameSite: "strict", path: "/", expires: new Date(expiresAt),
  });
}

/** Marks this browser as a clinic computer, where vets can switch in with a PIN. */
export const DEVICE_COOKIE = "vetapp-device";

export function setDeviceCookie(response: NextResponse, token: string, expiresAt: number) {
  response.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true, secure, sameSite: "strict", path: "/api/auth", expires: new Date(expiresAt),
  });
}

export function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return origin ? origin === request.nextUrl.origin : request.headers.get("sec-fetch-site") === "same-origin";
}

export function portalJSON(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

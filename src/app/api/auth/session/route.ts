import type { NextRequest } from "next/server";
import { PORTAL_COOKIE, portalJSON, portalSession, setPortalCookie } from "@/lib/utils/portal-cookie";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(PORTAL_COOKIE)?.value ?? "";
  const session = portalSession(token);
  if (!session) return portalJSON(null, 401);

  try {
    const result = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (result.ok) return portalJSON(session);
    if (result.status === 401 || result.status === 403) {
      const response = portalJSON(null, 401);
      setPortalCookie(response, "", 0);
      return response;
    }
  } catch {
    return portalJSON(null, 502);
  }
  return portalJSON(null, 502);
}

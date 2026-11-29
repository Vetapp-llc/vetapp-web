import type { NextRequest } from "next/server";
import { isSameOrigin, PORTAL_COOKIE, portalJSON, setPortalCookie } from "@/lib/utils/portal-cookie";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return portalJSON({ error: "forbidden origin" }, 403);
  const token = request.cookies.get(PORTAL_COOKIE)?.value;
  if (token) {
    try {
      const result = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(4000),
      });
      if (!result.ok && result.status !== 401) console.error("Portal session revocation failed");
    } catch {
      console.error("Portal session revocation unavailable");
    }
  }
  const response = portalJSON({ ok: true });
  setPortalCookie(response, "", 0);
  return response;
}

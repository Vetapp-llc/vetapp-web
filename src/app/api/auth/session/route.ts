import { forwardedPeer } from "@/lib/utils/client-ip";
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { PORTAL_COOKIE, portalJSON, portalSession, setPortalCookie } from "@/lib/utils/portal-cookie";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(PORTAL_COOKIE)?.value ?? "";
  const session = portalSession(token);
  if (!session) return portalJSON(null, 401);

  try {
    const result = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`, {
      headers: { ...forwardedPeer(request), Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (result.ok) {
      const draftKey = createHash("sha256").update("vetapp/visit-draft/v1\0").update(token).digest("base64");
      return portalJSON({ ...session, draftKey });
    }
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

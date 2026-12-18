import { NextRequest } from "next/server";
import { forwardedPeer } from "@/lib/utils/client-ip";
import { isSameOrigin, portalJSON } from "@/lib/utils/portal-cookie";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return portalJSON({ error: "origin" }, 403);
  const route = req.nextUrl.searchParams.get("action");
  if (route !== "application" && route !== "recovery")
    return portalJSON({ error: "action" }, 400);
  try {
    const res = await fetch(
      process.env.NEXT_PUBLIC_API_URL + "/api/auth/clinic-" + route,
      {
        method: "POST",
        headers: { ...forwardedPeer(req), "Content-Type": "application/json" },
        body: req.body,
        duplex: "half",
        redirect: "error",
        cache: "no-store",
      } as RequestInit,
    );
    return portalJSON(await res.json(), res.status);
  } catch {
    return portalJSON({ error: "unavailable" }, 503);
  }
}

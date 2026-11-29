import { type NextRequest, NextResponse } from "next/server";
import { petIdPattern, pinPattern, setPetShare, shareTokenPattern } from "@/lib/api/public";
import { isSameOrigin, portalJSON } from "@/lib/utils/portal-cookie";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return portalJSON({ message: "Forbidden origin" }, 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.code !== "string" || !pinPattern.test(body.code)) {
    return portalJSON({ message: "Invalid PIN" }, 400);
  }
  try {
    const result = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/public/pets/pin-lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: body.code }),
      cache: "no-store",
      redirect: "error",
    });
    if (!result.ok) {
      const response = portalJSON({ message: "PIN lookup unsuccessful" }, result.status);
      const retry = result.headers.get("Retry-After");
      if (retry) response.headers.set("Retry-After", retry);
      return response;
    }

    const data = await result.json();
    const id = data.pet?.id;
    const token = data.share_token;
    if (typeof id !== "string" || !petIdPattern.test(id) || typeof token !== "string" || !shareTokenPattern.test(token)) {
      return portalJSON({ message: "PIN lookup unavailable" }, 502);
    }
    const response = NextResponse.json({ id });
    setPetShare(response, id, token);
    return response;
  } catch {
    return portalJSON({ message: "PIN lookup unavailable" }, 502);
  }
}

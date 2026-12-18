import { forwardedPeer } from "@/lib/utils/client-ip";
import { NextRequest, NextResponse } from "next/server";
import {
  DEVICE_COOKIE, PORTAL_COOKIE, isSameOrigin, portalJSON, portalSession, setDeviceCookie, setPortalCookie,
} from "@/lib/utils/portal-cookie";

// Quick PIN sign-in on a clinic computer. The device token never leaves
// the httpOnly cookie: the browser only sees the clinic's vet list and
// sends a vet id + PIN.

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

function forgetDevice(response: NextResponse) {
  setDeviceCookie(response, "", 0);
  return response;
}

/** Vets who can switch in on this browser; 404 when it is not a clinic computer. */
export async function GET(request: NextRequest) {
  const device = request.cookies.get(DEVICE_COOKIE)?.value;
  if (!device) return portalJSON({ available: false }, 404);
  try {
    const res = await fetch(`${GO_API}/api/auth/device/staff`, {
      method: "POST",
      headers: { ...forwardedPeer(request), "Content-Type": "application/json" },
      body: JSON.stringify({ device_token: device }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (res.status === 401) return forgetDevice(portalJSON({ available: false }, 404));
    if (!res.ok) return portalJSON({ available: false }, 502);
    const data = await res.json();
    return portalJSON({ available: true, clinicName: data.clinic_name ?? "", staff: data.staff ?? [] });
  } catch {
    return portalJSON({ available: false }, 502);
  }
}

/** Sign in as one of the clinic's vets with their PIN, replacing any current session. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return portalJSON({ error: "forbidden origin" }, 403);
  const device = request.cookies.get(DEVICE_COOKIE)?.value;
  if (!device) return portalJSON({ code: "device_not_trusted" }, 401);
  const body = await request.json().catch(() => null);
  const userId = Number(body?.user_id);
  const pin = typeof body?.pin === "string" ? body.pin : "";
  if (!Number.isInteger(userId) || userId <= 0 || !/^\d{4}$/.test(pin)) return portalJSON({ code: "bad_request" }, 400);

  let res: Response;
  try {
    res = await fetch(`${GO_API}/api/auth/pin-login`, {
      method: "POST",
      headers: { ...forwardedPeer(request), "Content-Type": "application/json" },
      body: JSON.stringify({ device_token: device, user_id: userId, branch_id: body.branchId ?? 0, pin }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return portalJSON({ code: "unavailable" }, 502);
  }

  if (!res.ok) {
    const error = await res.json().catch(() => null);
    const code = typeof error?.code === "string" ? error.code : "error";
    if (res.status === 409 && code === "select_branch" && Array.isArray(error.branches)) return portalJSON({code, branches:error.branches},409);
    const out = portalJSON({ code, attemptsLeft: error?.attempts_left ?? null }, [401, 429].includes(res.status) ? res.status : 502);
    const retryAfter = res.headers.get("retry-after");
    if (retryAfter) out.headers.set("Retry-After", retryAfter);
    return code === "device_not_trusted" ? forgetDevice(out) : out;
  }

  const data = await res.json();
  const token = typeof data.access_token === "string" ? data.access_token : "";
  const session = portalSession(token);
  if (!session) return portalJSON({ code: "error" }, 502);

  // End the previous vet's session on the server, not just in the cookie.
  const previous = request.cookies.get(PORTAL_COOKIE)?.value;
  if (previous) {
    await fetch(`${GO_API}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${previous}` },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
  }

  const response = portalJSON({ ok: true, branch: data.branch ?? null, account: {expiresAt:session.expiresAt, user:{id:session.user.id},clinic:{zip:session.clinic?.zip}} });
  setPortalCookie(response, token, session.expiresAt);
  return response;
}

import { NextRequest, NextResponse } from "next/server";
import { DEVICE_COOKIE, isSameOrigin, portalJSON, portalSession, setDeviceCookie, setPortalCookie } from "@/lib/utils/portal-cookie";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return portalJSON({ error: "forbidden origin" }, 403);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const mfaCode = typeof body?.mfa_code === "string" ? body.mfa_code : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { message: "Email and password required" },
      { status: 400 },
    );
  }

  try {
    const res = await fetch(`${GO_API}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, mfa_code: mfaCode }),
    });

    if (!res.ok) {
      const error = res.status === 401 ? await res.json().catch(() => null) : null;
      if (error?.code === "mfa_required") return portalJSON({ code: "mfa_required" }, 401);
      const status = [401, 403, 429].includes(res.status) ? res.status : 502;
      const headers = new Headers({ "Cache-Control": "no-store" });
      const retryAfter = res.headers.get("retry-after");
      if (retryAfter) headers.set("Retry-After", retryAfter);
      return NextResponse.json(
        { message: status === 401 ? "Invalid credentials" : status === 429 ? "Too many attempts" : "Sign-in failed" },
        { status, headers },
      );
    }

    const data = await res.json();

    const token = typeof data.access_token === "string" ? data.access_token : "";
    const session = portalSession(token);
    if (!session) return portalJSON({ message: "Clinic or administrator account required" }, 403);
    const response = portalJSON({ ok: true });
    setPortalCookie(response, token, session.expiresAt);
    // A clinic sign-in with the password makes this browser a clinic
    // computer, where the clinic's vets can then switch in with a PIN.
    if (session.clinic?.groupId === "2") {
      await registerDevice(token, request.cookies.get(DEVICE_COOKIE)?.value ?? "", response);
    }
    return response;
  } catch {
    console.error("Portal sign-in unavailable");
    return portalJSON({ message: "Server error" }, 502);
  }
}

async function registerDevice(token: string, current: string, response: NextResponse) {
  try {
    const res = await fetch(`${GO_API}/api/auth/device`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ device_token: current }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return;
    const data = await res.json();
    const expiresAt = Date.parse(data.expires_at);
    if (typeof data.device_token === "string" && data.device_token && !isNaN(expiresAt)) {
      setDeviceCookie(response, data.device_token, expiresAt);
    }
  } catch {
    // PIN sign-in is a convenience; the password sign-in still succeeded.
  }
}

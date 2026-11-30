import { NextRequest, NextResponse } from "next/server";
import { isSameOrigin, portalJSON, portalSession, setPortalCookie } from "@/lib/utils/portal-cookie";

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
    return response;
  } catch {
    console.error("Portal sign-in unavailable");
    return portalJSON({ message: "Server error" }, 502);
  }
}

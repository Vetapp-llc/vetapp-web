import { NextRequest, NextResponse } from "next/server";
import { jwtDecode } from "@/lib/utils/jwt";
import { isPortalRole } from "@/lib/utils/session";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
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
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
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

    // Decode JWT to extract user profile (zip, company_name, etc.)
    const payload = jwtDecode(data.access_token);
    const groupId = String(payload.group_id ?? "");
    if (!isPortalRole(groupId)) {
      return NextResponse.json({ message: "Clinic or administrator account required" }, { status: 403 });
    }

    return NextResponse.json({
      access_token: data.access_token,
      refreshToken: data.refreshToken,
      user: {
        id: payload.sub,
        email: payload.email,
        name: [payload.first_name, payload.last_name]
          .filter(Boolean)
          .join(" "),
      },
      clinic: {
        zip: payload.zip ?? "",
        companyName: payload.company_name ?? "",
        groupId,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { message: "Server error" },
      { status: 500 },
    );
  }
}

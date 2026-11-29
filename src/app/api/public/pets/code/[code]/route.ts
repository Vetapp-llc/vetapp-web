import { NextRequest, NextResponse } from "next/server";
import { forwardedFor, pinPattern } from "@/lib/api/public";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  if (!pinPattern.test(code)) {
    return NextResponse.json({ message: "Invalid PIN" }, { status: 400 });
  }

  try {
    const res = await fetch(`${GO_API}/api/public/pets/code/${encodeURIComponent(code)}`, {
      cache: "no-store",
      headers: forwardedFor(request),
    });

    if (!res.ok) {
      // Pass the API's body through: a 429 carries retry_after.
      const headers = new Headers({ "Cache-Control": "private, no-store" });
      if (res.status === 429) {
        const err = await res.json().catch(() => ({}));
        const retryAfter = res.headers.get("retry-after") ?? err.retry_after;
        if (retryAfter) headers.set("Retry-After", String(retryAfter));
        return NextResponse.json({ message: "Too many attempts", retry_after: err.retry_after }, { status: 429, headers });
      }
      return NextResponse.json(
        { message: res.status === 404 ? "Pet not found" : "PIN lookup unavailable" },
        { status: res.status, headers },
      );
    }

    const data = await res.json();
    return NextResponse.json(data, {
      // Medical data behind a share token: never cache it on the CDN.
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Public pet code lookup error:", error);
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}

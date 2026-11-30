import { NextRequest, NextResponse } from "next/server";
import { PET_SHARE_COOKIE, petIdPattern, petShareHeaders } from "@/lib/api/public";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!petIdPattern.test(id)) {
    return NextResponse.json({ message: "Pet not found" }, { status: 404 });
  }

  try {
    const res = await fetch(`${GO_API}/api/public/pets/${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: petShareHeaders(id, request.cookies.get(PET_SHARE_COOKIE)?.value),
    });

    if (!res.ok) {
      return NextResponse.json(
        { message: res.status === 404 ? "Pet not found" : "Pet profile unavailable" },
        { status: res.status, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const data = await res.json();
    return NextResponse.json(data, {
      // Medical data behind a share token: never cache it on the CDN.
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    console.error("Public pet profile unavailable");
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}

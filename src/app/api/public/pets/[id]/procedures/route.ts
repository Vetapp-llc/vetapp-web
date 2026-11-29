import { NextRequest, NextResponse } from "next/server";
import { PET_SHARE_COOKIE, petIdPattern, petShareHeaders, procedureTypePattern } from "@/lib/api/public";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const tp = request.nextUrl.searchParams.get("tp");
  if (!petIdPattern.test(id)) {
    return NextResponse.json({ message: "Pet not found" }, { status: 404 });
  }
  if (tp !== null && !procedureTypePattern.test(tp)) {
    return NextResponse.json({ message: "Invalid procedure type" }, { status: 400 });
  }
  const query = tp ? `?tp=${encodeURIComponent(tp)}` : "";

  try {
    const res = await fetch(`${GO_API}/api/public/pets/${encodeURIComponent(id)}/procedures${query}`, {
      cache: "no-store",
      headers: petShareHeaders(id, request.cookies.get(PET_SHARE_COOKIE)?.value),
    });

    if (!res.ok) {
      return NextResponse.json(
        { message: res.status === 404 ? "Not found" : "Procedures unavailable" },
        { status: res.status, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const data = await res.json();
    return NextResponse.json(data, {
      // Medical data behind a share token: never cache it on the CDN.
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    console.error("Public pet procedures unavailable");
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}

import { forwardedPeer } from "@/lib/utils/client-ip";
import { NextRequest, NextResponse } from "next/server";

import { isSameOrigin, PORTAL_COOKIE, portalJSON, portalSession } from "@/lib/utils/portal-cookie";

const GO_API = process.env.NEXT_PUBLIC_API_URL!;
const FORWARD_HEADERS = ["accept", "content-type", "idempotency-key", "x-vetapp-branch", "x-vetapp-branch-id"];
const PORTAL_AUTH = new Set(["me", "change-password", "pin", "admin-mode"]);
// Sub-paths of an allowed auth path: /auth/admin-mode/code, /unlock.
const PORTAL_AUTH_SUB = new Map([["admin-mode", new Set(["code", "unlock"])]]);

async function proxy(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  // Reject path tricks; each segment is re-encoded.
  if (path.some((p) => p === ".." || p === "." || p === "")) {
    return NextResponse.json({ error: "bad path" }, { status: 400 });
  }
  if (path[0] === "public" || (path[0] === "auth" && !(
      (path.length === 2 && PORTAL_AUTH.has(path[1])) ||
      (path.length === 3 && PORTAL_AUTH_SUB.get(path[1])?.has(path[2]))))) {
    return portalJSON({ error: "not found" }, 404);
  }
  const hasBody = !["GET", "HEAD"].includes(request.method);
  if (hasBody && !isSameOrigin(request)) return portalJSON({ error: "forbidden origin" }, 403);
  const token = request.cookies.get(PORTAL_COOKIE)?.value ?? "";
  if (!portalSession(token)) return portalJSON({ error: "invalid or expired token" }, 401);

  const target = `${GO_API}/api/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  for (const key of FORWARD_HEADERS) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }

  let res: Response;
  try {
    for(const [key,value] of Object.entries(forwardedPeer(request))) headers.set(key,value);
    res = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    console.error("Portal API unavailable");
    return NextResponse.json({ error: "backend unreachable" }, { status: 502 });
  }

  const body = await res.arrayBuffer();
  return new NextResponse(body.byteLength ? body : null, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" },
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;

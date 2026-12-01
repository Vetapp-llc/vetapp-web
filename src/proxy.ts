import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { setPetShare, shareTokenPattern } from "@/lib/api/public";

const localeProxy = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const match = request.nextUrl.pathname.match(/^\/(?:ka\/|en\/|ru\/)?pet\/([0-9]{1,20})\/?$/);
  const token = request.nextUrl.searchParams.get("s");
  if (request.method === "GET" && match && token !== null) {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("s");
    const redirect = NextResponse.redirect(clean);
    redirect.headers.set("Cache-Control", "private, no-store");
    if (shareTokenPattern.test(token)) setPetShare(redirect, match[1], token);
    return redirect;
  }
  const response = localeProxy(request);
  if (response.status >= 300 && response.status < 400) return response;

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const overrides = response.headers.get("x-middleware-override-headers");
  response.headers.set("x-middleware-override-headers", [overrides, "content-security-policy"].filter(Boolean).join(","));
  response.headers.set("x-middleware-request-content-security-policy", policy);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|(?:ka|en|ru)/?$|.*\\..*).*)"],
};

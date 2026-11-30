import type { NextResponse } from "next/server";

export const petIdPattern = /^[0-9]{1,20}$/;
export const pinPattern = /^[0-9]{6}$/;
export const procedureTypePattern = /^[0-9]{1,10}$/;
export const shareTokenPattern = /^[A-Za-z0-9_-]{32}$/;
export const PET_SHARE_COOKIE = "vetapp-pet-share";

export function setPetShare(response: NextResponse, id: string, token: string) {
  response.cookies.set(PET_SHARE_COOKIE, `${id}.${token}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
  });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
}

export function petShareHeaders(id: string, cookie: string | undefined): Record<string, string> {
  const [petId, token] = cookie?.split(".") ?? [];
  return petId === id && shareTokenPattern.test(token ?? "") ? { "X-Pet-Share": token } : {};
}

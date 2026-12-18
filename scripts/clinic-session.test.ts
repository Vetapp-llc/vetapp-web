import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/auth/session/route";
import { PORTAL_COOKIE } from "../src/lib/utils/portal-cookie";

test("session revalidation forwards only the configured client address", async (t) => {
  const old = process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  t.after(() => {
    if (old === undefined) delete process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
    else process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER = old;
  });
  const payload = Buffer.from(
    JSON.stringify({
      group_id: 2,
      sub: "99",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url");
  const request = new NextRequest("http://localhost:3002/api/auth/session", {
    headers: {
      cookie: PORTAL_COOKIE + "=test." + payload + ".test",
      "x-client-ip": "192.0.2.1",
      "x-forwarded-for": "192.0.2.99",
    },
  });
  const forwarded: (string | null)[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      forwarded.push(new Headers(options.headers).get("x-forwarded-for"));
      return new Response("{}");
    },
  );
  process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER = "x-client-ip";
  assert.equal((await GET(request)).status, 200);
  delete process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  assert.equal((await GET(request)).status, 200);
  process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER = "x-missing";
  const rejected = await GET(request);
  assert.equal(rejected.status, 502);
  assert.equal(rejected.headers.has("set-cookie"), false);
  assert.deepEqual(forwarded, ["192.0.2.1", null]);
});

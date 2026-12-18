import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as quick } from "../src/app/api/auth/quick/route";
import { POST } from "../src/app/api/auth/login/route";
import { keyboardScript } from "../src/lib/utils/keyboardScript";

test("keyboard hint classifies single letters only", () => {
  for (const [key, script] of [
    ["ა", "georgian"],
    ["Z", "latin"],
    ["я", "cyrillic"],
    ["1", null],
    ["Enter", null],
    ["Shift", null],
    ["#", null],
    ["Dead", null],
    ["CapsLock", null],
  ]) {
    assert.equal(keyboardScript(String(key)), script);
  }
});

test("portal waits for a branch before setting the session cookie", async (t) => {
  const trusted = process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  delete process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  t.after(() => {
    if (trusted !== undefined)
      process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER = trusted;
  });
  const branches = [
    { id: 3, name: "ცენტრი" },
    { id: 6, name: "South" },
  ];
  const payload = Buffer.from(
    JSON.stringify({
      sub: "9",
      group_id: 5,
      zip: "1234",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url");
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const data = JSON.parse(String(options.body));
      assert.equal(data.select_branch, true);
      if (!data.branch_id)
        return Response.json(
          { code: "select_branch", branches },
          { status: 409 },
        );
      assert.equal(data.branch_id, 3);
      return Response.json({
        branch: branches[0],
        access_token: "test." + payload + ".test",
      });
    },
  );
  const login = (branchId: number) =>
    POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:3002",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: "name@example.test",
          password: "dummy",
          branchId,
        }),
      }),
    );
  const prompt = await login(0);
  assert.equal(prompt.status, 409);
  assert.equal(prompt.headers.has("set-cookie"), false);
  assert.deepEqual((await prompt.json()).branches, branches);
  const ok = await login(3);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.has("set-cookie"), true);
  assert.deepEqual(await ok.json(), {
    ok: true,
    branch: branches[0],
    account: { expiresAt: JSON.parse(Buffer.from(payload,"base64url").toString()).exp*1000, user: { id: "9" }, clinic: { zip: "1234" } },
  });
});

test("PIN switch waits for a branch before setting the session cookie", async (t) => {
  const trusted = process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  delete process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER;
  t.after(() => {
    if (trusted !== undefined)
      process.env.VETAPP_TRUSTED_CLIENT_IP_HEADER = trusted;
  });
  const branches = [
    { id: 3, name: "ცენტრი" },
    { id: 6, name: "South" },
  ];
  const payload = Buffer.from(
    JSON.stringify({
      sub: "9",
      group_id: 2,
      zip: "1234",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url");
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const data = JSON.parse(String(options.body));
      assert.equal(data.device_token,"mock-device");
      if (!data.branch_id)
        return Response.json(
          { code: "select_branch", branches },
          { status: 409 },
        );
      assert.equal(data.branch_id, 3);
      return Response.json({
        branch: branches[0],
        access_token: "test." + payload + ".test",
      });
    },
  );
  const login = (branchId: number) =>
    quick(
      new NextRequest("http://localhost:3002/api/auth/quick", {
        method: "POST",
        headers: {
          cookie: "vetapp-device=mock-device",
          origin: "http://localhost:3002",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          user_id: 9, pin: "6831",
          branchId,
        }),
      }),
    );
  const prompt = await login(0);
  assert.equal(prompt.status, 409);
  assert.equal(prompt.headers.has("set-cookie"), false);
  assert.deepEqual((await prompt.json()).branches, branches);
  const ok = await login(3);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.has("set-cookie"), true);
  assert.deepEqual(await ok.json(), {
    ok: true,
    branch: branches[0],
    account: { expiresAt: JSON.parse(Buffer.from(payload,"base64url").toString()).exp*1000, user: { id: "9" }, clinic: { zip: "1234" } },
  });
});

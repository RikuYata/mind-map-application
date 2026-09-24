import { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Client } from "pg";

import "dotenv/config";

import { findCookie, JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";


describe("CSRF対策 (`csrfProtection`)", () => {

  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `csrf-test-${Date.now()}@example.com`;
  const testPassword = "password1234";

  // session_id/access_tokenのみを含み、csrf_token(cookie)を含まないCookieヘッダー
  let sessionCookieHeader: string;
  // session_id/access_token/csrf_tokenを含むCookieヘッダー
  let fullCookieHeader: string;
  let csrfToken: string;

  beforeAll(async () => {
    ({ server, baseUrl, conn } = await setupAuthTestServer());

    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });

    const setCookies = loginRes.headers.getSetCookie();
    const sessionId = findCookie("session_id", setCookies);
    const accessToken = findCookie("access_token", setCookies);
    const csrfCookie = findCookie("csrf_token", setCookies);

    sessionCookieHeader = [sessionId, accessToken]
      .map((c) => c?.split(";")[0])
      .join("; ");

    csrfToken = csrfCookie!.split(";")[0].split("=")[1];
    fullCookieHeader = [sessionId, accessToken, csrfCookie]
      .map((c) => c?.split(";")[0])
      .join("; ");
  });

  afterAll(async () => {
    await conn.query(`delete from users where email = $1`, [testEmail]);
    await teardownAuthTestServer({ server, baseUrl, conn });
  });

  test("GET/HEAD/OPTIONSはCSRFチェックをスキップする", async () => {
    // csrf_token(cookie)もx-csrf-tokenヘッダーも付与せず、CSRF検証が働かないことを確認する
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      method: "GET",
      headers: {
        ...JSON_HEADERS,
        Cookie: sessionCookieHeader,
      },
    });

    expect(res.status).toBe(200);
  });

  test("state-changing (POST等) で cookie の csrf_token とヘッダー x-csrf-token が一致すれば通過", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        Cookie: fullCookieHeader,
        "x-csrf-token": csrfToken,
      },
    });

    expect(res.status).toBe(200);
  });
  test("一致しない場合 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        Cookie: fullCookieHeader,
        "x-csrf-token": "90d4439b8dd5ea1cc621962a971218e4",
      },
    })
    expect(res.status).toBe(403);


  })
  test("どちらか欠落している場合 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        Cookie: fullCookieHeader,
      },
    })
    expect(res.status).toBe(403);
  })

  test("長さが異なるトークン同士でも安全に403判定される（timingSafeEqual前のlength比較）", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        Cookie: fullCookieHeader,
        "x-csrf-token": "1962a971218e4",
      },
    })
    expect(res.status).toBe(403);

  })
});
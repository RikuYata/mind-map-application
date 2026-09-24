import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { findCookie, JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

describe("GET /api/auth/me", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `me-test-${Date.now()}@example.com`;
  const testPassword = "password1234";

  beforeAll(async () => {
    ({ server, baseUrl, conn } = await setupAuthTestServer());

    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
  });

  afterAll(async () => {
    await conn.query(`delete from users where email = $1`, [testEmail]);
    await teardownAuthTestServer({ server, baseUrl, conn });
  });

  test("未認証で401", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  test("認証済みで200 + email等ユーザー情報を返す", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const setCookies = loginRes.headers.getSetCookie();
    const cookieHeader = ["session_id", "access_token"]
      .map((name) => findCookie(name, setCookies)!.split(";")[0])
      .join("; ");

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.email).toBe(testEmail);
    expect(body.id).toBeDefined();
  });

  test("session失効後は401", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const setCookies = loginRes.headers.getSetCookie();
    const cookieHeader = ["session_id", "access_token"]
      .map((name) => findCookie(name, setCookies)!.split(";")[0])
      .join("; ");

    await conn.query(
      `UPDATE sessions SET revoked_at = NOW() WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [testEmail]
    );

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(401);
  });
});

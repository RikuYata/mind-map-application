import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { findCookie, JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

describe("POST /api/auth/logout", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `logout-test-${Date.now()}@example.com`;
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

  const login = async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const setCookies = res.headers.getSetCookie();
    const cookieHeader = ["session_id", "access_token", "csrf_token"]
      .map((name) => findCookie(name, setCookies)!.split(";")[0])
      .join("; ");
    const csrfToken = findCookie("csrf_token", setCookies)!.split(";")[0].split("=")[1];
    return { cookieHeader, csrfToken };
  };

  test("認証済みユーザーが呼ぶとsessions/access_tokens/refresh_tokensがrevoked_at設定される", async () => {
    const { cookieHeader, csrfToken } = await login();
    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;

    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
    });

    expect(res.status).toBe(200);

    const sessionsRes = await conn.query(
      `SELECT revoked_at FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    const accessTokensRes = await conn.query(
      `SELECT revoked_at FROM access_tokens WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    const refreshTokensRes = await conn.query(
      `SELECT revoked_at FROM refresh_tokens WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    expect(sessionsRes.rows[0].revoked_at).not.toBeNull();
    expect(accessTokensRes.rows[0].revoked_at).not.toBeNull();
    expect(refreshTokensRes.rows[0].revoked_at).not.toBeNull();
  });

  test("対象行が0件でも200を返す（冪等性、並行リクエストで検証）", async () => {
    const { cookieHeader, csrfToken } = await login();

    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
      }),
      fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
      }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
  });

  test("全Cookie（session_id, access_token, refresh_token, csrf_token）がクリアされる", async () => {
    const { cookieHeader, csrfToken } = await login();

    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
    });

    const setCookies = res.headers.getSetCookie();
    for (const name of ["session_id", "access_token", "refresh_token", "csrf_token"]) {
      expect(findCookie(name, setCookies)).toMatch(/Expires=/i);
    }
  });

  test("未認証状態で呼ぶと401", async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(401);
  });
});

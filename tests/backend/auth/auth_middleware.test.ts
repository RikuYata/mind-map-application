import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { findCookie, JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

// 認証ミドルウェア (`requireAuthSession` / `requireValidSession`) のテスト
// 対象エンドポイント: GET /api/auth/me（GETのためCSRF検証はスキップされ、ミドルウェアの挙動を独立して確認できる）
describe("認証ミドルウェア (requireAuthSession / requireValidSession)", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `auth-middleware-test-${Date.now()}@example.com`;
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
    const sessionId = findCookie("session_id", setCookies);
    const accessToken = findCookie("access_token", setCookies);
    const cookieHeader = [sessionId, accessToken].map((c) => c?.split(";")[0]).join("; ");
    return { cookieHeader, sessionId, accessToken };
  };

  test("session_id または access_token cookie が欠落していれば 401（requireAuthSession）", async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  test("有効なsession+access_tokenで req.user.id がセットされ次へ進む", async () => {
    const { cookieHeader } = await login();
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBeDefined();
    expect(body.email).toBe(testEmail);
  });

  test("session/access_tokenがDBに存在しない、または期限切れ・失効済みで 401", async () => {
    const { cookieHeader } = await login();
    await conn.query(
      `UPDATE access_tokens SET revoked_at = NOW() WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [testEmail]
    );

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(401);
  });

  test("access_tokenのbcrypt比較が不一致なら 401", async () => {
    const { sessionId } = await login();
    const fakeAccessToken = "access_token=" + "0".repeat(64);
    const cookieHeader = [sessionId, fakeAccessToken].join("; ");

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(401);
  });

  test("session_version と auth_version 不一致時、sessions/access_tokens/refresh_tokensを一括失効させたうえで 401", async () => {
    const { cookieHeader } = await login();
    await conn.query(`UPDATE users SET auth_version = auth_version + 1 WHERE email = $1`, [testEmail]);

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });

    expect(res.status).toBe(401);

    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;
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

  test("DBエラー発生時は 401 を返し、詳細をレスポンスに漏らさない", async () => {
    const { cookieHeader } = await login();
    const querySpy = vi
      .spyOn(Client.prototype, "query")
      .mockRejectedValueOnce(new Error("simulated db failure"));

    try {
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { ...JSON_HEADERS, Cookie: cookieHeader },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(JSON.stringify(body)).not.toContain("simulated db failure");
    } finally {
      querySpy.mockRestore();
    }
  });
});

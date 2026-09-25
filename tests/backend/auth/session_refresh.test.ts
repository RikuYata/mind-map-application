import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { findCookie, JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

describe("POST /api/auth/session/refresh", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `session-refresh-test-${Date.now()}@example.com`;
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
    const sessionId = findCookie("session_id", setCookies)!.split(";")[0];
    const accessToken = findCookie("access_token", setCookies)!.split(";")[0];
    const refreshToken = findCookie("refresh_token", setCookies)!.split(";")[0];
    const csrfCookie = findCookie("csrf_token", setCookies)!.split(";")[0];
    const csrfToken = csrfCookie.split("=")[1];
    return { sessionId, accessToken, refreshToken, csrfCookie, csrfToken };
  };

  // requireAuthSession は access_token cookie の「存在」のみを見るため、失効済みでも常に付与する
  const refreshHeaders = (cookies: string[], accessToken: string, csrfCookie: string, csrfToken: string) => ({
    ...JSON_HEADERS,
    Cookie: [...cookies, accessToken, csrfCookie].join("; "),
    "x-csrf-token": csrfToken,
  });

  test("requireValidSession を経由せず動作する（アクセストークン失効後でも呼べる）", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();
    await conn.query(
      `UPDATE access_tokens SET revoked_at = NOW() WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [testEmail]
    );

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(200);
  });

  test("session_id または refresh_token cookie欠落で 401", async () => {
    const { sessionId, accessToken, csrfCookie, csrfToken } = await login();

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(401);
  });

  test("session_id cookie欠落でも401", async () => {
    const { accessToken, refreshToken, csrfCookie, csrfToken } = await login();

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(401);
  });

  test("refresh_tokenが期限切れ・失効済みで 401", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();
    await conn.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [testEmail]
    );

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(401);
  });

  test("session_version と auth_version 不一致時に全失効 + 401", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();
    await conn.query(`UPDATE users SET auth_version = auth_version + 1 WHERE email = $1`, [testEmail]);

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(401);

    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;
    const sessionsRes = await conn.query(
      `SELECT revoked_at FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    expect(sessionsRes.rows[0].revoked_at).not.toBeNull();
  });

  test("有効なrefresh_tokenと不一致（再利用検知）の場合、セッション全体を即時失効しCookieクリア + 401", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();

    // 1回目のリフレッシュでrefresh_tokenがローテーションされる
    const firstRefresh = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });
    expect(firstRefresh.status).toBe(200);

    // ローテーション済みの古いrefresh_tokenを再利用する（盗難の疑いを模擬）
    const reuseRes = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(reuseRes.status).toBe(401);
    const setCookies = reuseRes.headers.getSetCookie();
    for (const name of ["session_id", "access_token", "refresh_token", "csrf_token"]) {
      const cookie = findCookie(name, setCookies);
      expect(cookie).toMatch(/Expires=/i);
    }

    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;
    const sessionsRes = await conn.query(
      `SELECT revoked_at FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    expect(sessionsRes.rows[0].revoked_at).not.toBeNull();
  });

  test("正常時、旧refresh_tokenがrevoked_at設定・replaced_by_token_hashが記録される", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();
    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;

    const beforeRes = await conn.query(
      `SELECT id FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    const oldRefreshTokenId = beforeRes.rows[0].id;

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });
    expect(res.status).toBe(200);

    const afterRes = await conn.query(`SELECT revoked_at, replaced_by_token_hash FROM refresh_tokens WHERE id = $1`, [
      oldRefreshTokenId,
    ]);
    expect(afterRes.rows[0].revoked_at).not.toBeNull();
    expect(afterRes.rows[0].replaced_by_token_hash).not.toBeNull();
  });

  test("正常時、rotation_counterがインクリメントされ新しいaccess_token/refresh_tokenが発行される", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();
    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;
    const beforeRotation = (
      await conn.query(
        `SELECT rotation_counter FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [userId]
      )
    ).rows[0].rotation_counter;

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });
    expect(res.status).toBe(200);

    const afterRotation = (
      await conn.query(
        `SELECT rotation_counter FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [userId]
      )
    ).rows[0].rotation_counter;

    expect(Number(afterRotation)).toBe(Number(beforeRotation) + 1);
  });

  test("正常時 200 + 新Cookieが返る", async () => {
    const { sessionId, accessToken, refreshToken, csrfCookie, csrfToken } = await login();

    const res = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: "POST",
      headers: refreshHeaders([sessionId, refreshToken], accessToken, csrfCookie, csrfToken),
    });

    expect(res.status).toBe(200);
    const setCookies = res.headers.getSetCookie();
    expect(findCookie("access_token", setCookies)).toBeDefined();
    expect(findCookie("refresh_token", setCookies)).toBeDefined();
  });
});

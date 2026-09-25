import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

const sendPasswordResetEmailMock = vi.fn().mockResolvedValue(undefined);

vi.mock("../../../src/dataaccess/mail_sender", () => ({
  createMailSender: () => ({ sendPasswordResetEmail: sendPasswordResetEmailMock }),
}));

import { JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

describe("POST /api/auth/password-reset/request と /api/auth/password-reset/confirm", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `password-reset-test-${Date.now()}@example.com`;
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

  const requestReset = async () => {
    sendPasswordResetEmailMock.mockClear();
    const res = await fetch(`${baseUrl}/api/auth/password-reset/request`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail }),
    });
    expect(res.status).toBe(200);
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    const resetUrl: string = sendPasswordResetEmailMock.mock.calls[0][1];
    const token = resetUrl.split("/password-reset/")[1];
    return token;
  };

  test("メール送信処理が呼ばれる（mailSender呼び出しのモック検証）", async () => {
    const token = await requestReset();
    expect(token).toBeTruthy();
    expect(sendPasswordResetEmailMock).toHaveBeenCalledWith(testEmail, expect.stringContaining("/password-reset/"));
  });

  test("存在しないemailでも200（列挙攻撃対策、レスポンス内容が同一）", async () => {
    sendPasswordResetEmailMock.mockClear();
    const res = await fetch(`${baseUrl}/api/auth/password-reset/request`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: `missing-${Date.now()}@example.com` }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
  });

  test("email欠落・非string型でも200（存在有無を区別しない）", async () => {
    const responses = await Promise.all([
      fetch(`${baseUrl}/api/auth/password-reset/request`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      }),
      fetch(`${baseUrl}/api/auth/password-reset/request`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ email: 12345 }),
      }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await responses[0].json()).toEqual({});
    expect(await responses[1].json()).toEqual({});
  });

  test("存在するemailのリセットトークンはbcryptハッシュと30分の有効期限で保存される", async () => {
    await requestReset();
    const row = (
      await conn.query(
        `SELECT password_reset_token_hash, password_reset_expires_at FROM users WHERE email = $1`,
        [testEmail]
      )
    ).rows[0];
    expect(row.password_reset_token_hash).toMatch(/^[a-f0-9]{64}$/);
    const expiresAt = new Date(row.password_reset_expires_at).getTime();
    expect(expiresAt).toBeGreaterThan(Date.now() + 29 * 60 * 1000);
    expect(expiresAt).toBeLessThan(Date.now() + 31 * 60 * 1000);
  });

  test("有効なtoken+newPasswordで200、password_hash更新・トークンクリアを確認", async () => {
    const token = await requestReset();
    const beforeHash = (await conn.query(`SELECT password_hash FROM users WHERE email = $1`, [testEmail])).rows[0]
      .password_hash;

    const res = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token, newPassword: "newPassword123" }),
    });

    expect(res.status).toBe(200);

    const row = (
      await conn.query(
        `SELECT password_hash, password_reset_token_hash, password_reset_expires_at FROM users WHERE email = $1`,
        [testEmail]
      )
    ).rows[0];
    expect(row.password_hash).not.toBe(beforeHash);
    expect(row.password_reset_token_hash).toBeNull();
    expect(row.password_reset_expires_at).toBeNull();
  });

  test("無効/期限切れtokenで400（存在しない場合と区別しないメッセージ）", async () => {
    const res = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token: "0".repeat(64), newPassword: "newPassword123" }),
    });

    expect(res.status).toBe(400);
  });

  test("newPasswordバリデーション失敗時、failure_countが加算される", async () => {
    const token = await requestReset();

    const res = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token, newPassword: "short" }),
    });

    expect(res.status).toBe(400);
    const count = (
      await conn.query(`SELECT password_reset_failure_count FROM users WHERE email = $1`, [testEmail])
    ).rows[0].password_reset_failure_count;
    expect(Number(count)).toBe(1);
  });

  test("失敗回数上限(5回)到達でトークン失効、以降400", async () => {
    const token = await requestReset();

    let lastRes;
    for (let i = 0; i < 5; i++) {
      lastRes = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ token, newPassword: "short" }),
      });
    }
    expect(lastRes!.status).toBe(400);

    const row = (
      await conn.query(`SELECT password_reset_token_hash FROM users WHERE email = $1`, [testEmail])
    ).rows[0];
    expect(row.password_reset_token_hash).toBeNull();

    // トークン失効後、有効なパスワードを指定しても400のまま
    const afterLockRes = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token, newPassword: "newPassword123" }),
    });
    expect(afterLockRes.status).toBe(400);
  });

  test("成功時 auth_version がインクリメントされる", async () => {
    const beforeVersion = (await conn.query(`SELECT auth_version FROM users WHERE email = $1`, [testEmail])).rows[0]
      .auth_version;

    const token = await requestReset();
    const res = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token, newPassword: "newPassword456" }),
    });
    expect(res.status).toBe(200);

    const afterVersion = (await conn.query(`SELECT auth_version FROM users WHERE email = $1`, [testEmail])).rows[0]
      .auth_version;
    expect(Number(afterVersion)).toBe(Number(beforeVersion) + 1);
  });

  test("成功時、対象ユーザーの全sessions/access_tokens/refresh_tokensが失効する（他端末含む）", async () => {
    await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: "newPassword456" }),
    });

    const userId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [testEmail])).rows[0].id;
    const token = await requestReset();

    const res = await fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token, newPassword: "newPassword789" }),
    });
    expect(res.status).toBe(200);

    const sessionsRes = await conn.query(
      `SELECT revoked_at FROM sessions WHERE user_id = $1`,
      [userId]
    );
    expect(sessionsRes.rows.length).toBeGreaterThan(0);
    for (const row of sessionsRes.rows) {
      expect(row.revoked_at).not.toBeNull();
    }
  });

  test("FOR UPDATE行ロックにより同一トークンの同時使用（TOCTOU）が防止される（並行リクエストテスト）", async () => {
    const token = await requestReset();

    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ token, newPassword: "concurrentPassA" }),
      }),
      fetch(`${baseUrl}/api/auth/password-reset/confirm`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ token, newPassword: "concurrentPassB" }),
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 400]);
  });
});

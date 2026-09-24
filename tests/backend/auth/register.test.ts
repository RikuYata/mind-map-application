import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { JSON_HEADERS, setupAuthTestServer, teardownAuthTestServer } from "./test_helpers";

// /api/auth/register の試作テスト
// 前提: DATABASE_URLが有効なPostgreSQLを指していること（docker-compose起動済み）
describe("POST /api/auth/register", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `register-test-${Date.now()}@example.com`;

  beforeAll(async () => {
    ({ server, baseUrl, conn } = await setupAuthTestServer());
  });

  afterAll(async () => {
    await teardownAuthTestServer({ server, baseUrl, conn });
  });

  afterEach(async () => {
    // 他テストファイルが共有DBに作成した行を巻き込まないよう自テストの行のみ削除
    await conn.query(`delete from users where email like $1`, [`${testEmail.split("@")[0].replace(/[+-].*$/, "")}%@example.com`])
  })

  test("有効なemail/passwordで登録すると201とnormalizedEmailを返す", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: `  ${testEmail.toUpperCase()}  `, password: "password123" }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.normalizedEmail).toBe(testEmail);
  });

  test("パスワードが8文字未満なら400を返す", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: "short-password@example.com", password: "short" }),
    });

    expect(res.status).toBe(400);
  });

  test("Originヘッダが不正なら403を返す", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://evil.example.com",
      },
      body: JSON.stringify({ email: testEmail, password: "password123" }),
    });

    expect(res.status).toBe(403);
  });

  test("email形式不正で400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: "short-passwsmpleom", password: "shortshort" }),
    },);

    expect(res.status).toBe(400);
  })

  test("email欠落/非string型で400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: 12345, password: "password123" })
    });

    expect(res.status).toBe(400);
  })

  test("Content-Type が application/json でない場合 400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ testEmail, password: "password123" })
    });

    expect(res.status).toBe(400);
  })

  test("既存メールと重複登録で 400", async () => {
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: "password123" })
    });
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: "password123" })
    });

    expect(res.status).toBe(400);
  })

  test("email正規化（前後空白・大文字小文字）が重複判定にも反映される", async () => {
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail, password: "password123" })
    });
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: testEmail.toUpperCase(), password: "password123" })
    });

    expect(res.status).toBe(400);
  })

});

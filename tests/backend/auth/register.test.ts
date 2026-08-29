import { afterAll, beforeAll, describe, expect, test } from "vitest";
import express from "express";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { authRouter } from "../../../src/presentation/auth_router";
import { ConnectToDatabase } from "../../../src/dataaccess/connection";

// /api/auth/register の試作テスト
// 前提: DATABASE_URLが有効なPostgreSQLを指していること（docker-compose起動済み）
describe("POST /api/auth/register", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `register-test-${Date.now()}@example.com`;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(authRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    baseUrl = `http://localhost:${port}`;

    conn = await ConnectToDatabase();
  });

  afterAll(async () => {
    await conn.query(`delete from users where email = $1`, [testEmail]);
    await conn.end();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test("有効なemail/passwordで登録すると201とnormalizedEmailを返す", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: `  ${testEmail.toUpperCase()}  `, password: "password123" }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.normalizedEmail).toBe(testEmail);
  });

  test("パスワードが8文字未満なら400を返す", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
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
});

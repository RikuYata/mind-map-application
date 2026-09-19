import { Server } from "http";
import { describe } from "node:test";
import { Client } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import express from "express";
import { authRouter } from "../../../src/presentation/auth_router";
import { resolve } from "dns";
import { features } from "process";

import "dotenv/config"

import { ConnectToDatabase } from "../../../src/dataaccess/connection";

// /api/auth/loginの試作テスト
// ⚠️ 前提: DATABASE_URLが有効なPostgreSQLを指していると(docker-compose起動済み)
describe("POST /api/auth/login", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const testEmail = `register-test-${Date.now()}@example.com`;
  const testPassword = "password1234";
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
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });

  })

  afterAll(async () => {
    await conn.query(`delete from users where email = $1`, [testEmail]);
    await conn.end();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  })

  test("正しい email/password で 200 + Set-Cookie", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",

      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });

    expect(res.status).toBe(200);

    const setCookies = res.headers.getSetCookie();
    const findCookie = (name: string) =>
      setCookies.find((c) => c.startsWith(`${name}=`));

    for (const name of ["session_id", "access_token", "refresh_token", "csrf_token"]) {
      const cookie = findCookie(name);
      expect(cookie).toBeDefined();
      expect(cookie).toContain("Path=/");
      expect(cookie).toMatch(/SameSite=Lax/i);
    }

    // HttpOnly: JSから読めてはいけないCookie
    for (const name of ["session_id", "access_token", "refresh_token"]) {
      expect(findCookie(name)).toMatch(/HttpOnly/i);
    }

    // csrf_tokenはヘッダー付与のためJSから読める必要があり、HttpOnly付与は不可
    expect(findCookie("csrf_token")).not.toMatch(/HttpOnly/i);

    // NODE_ENV=production以外ではSecure属性は付与されない(isProduction依存の仕様)
    if (process.env.NODE_ENV !== "production") {
      for (const name of ["session_id", "access_token", "refresh_token", "csrf_token"]) {
        expect(findCookie(name)).not.toMatch(/Secure/i);
      }
    }
  })
})
import { METHODS, Server } from "http";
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

  const cookieNameList: string[] = ["session_id", "access_token", "refresh_token"];

  const findCookie = (name: string, cookies: string[]) =>
    cookies.find((c) => c.startsWith(`${name}=`));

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


    for (const name of cookieNameList) {
      const cookie = findCookie(name, setCookies);
      expect(cookie).toBeDefined();
      expect(cookie).toContain("Path=/");
      expect(cookie).toMatch(/SameSite=Lax/i);
    }

    // HttpOnly: JSから読めてはいけないCookie
    for (const name of cookieNameList) {
      expect(findCookie(name, setCookies)).toMatch(/HttpOnly/i);
    }

    // csrf_tokenはヘッダー付与のためJSから読める必要があり、HttpOnly付与は不可
    expect(findCookie("csrf_token", setCookies)).not.toMatch(/HttpOnly/i);

    // NODE_ENV=production以外ではSecure属性は付与されない(isProduction依存の仕様)
    if (process.env.NODE_ENV !== "production") {
      for (const name of ["session_id", "access_token", "refresh_token", "csrf_token"]) {
        expect(findCookie(name, setCookies)).not.toMatch(/Secure/i);
      }
    }
  })

  test("Cookie属性: HttpOnly, Secure(本番相当), SameSite=Lax, 各maxAgeが仕様通り（session/refresh=7日, access=15分）", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });

    const setCookies = res.headers.getSetCookie();

    const extractMaxAge = (cookie: string | undefined): number => {
      const match = cookie?.match(/Max-Age=(\d+)/i);
      return match ? Number(match[1]) : NaN;
    };

    for (const name of cookieNameList) {
      const cookie = findCookie(name, setCookies);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
    }

    // NODE_ENV=production相当を想定し、Secure属性の有無はisProductionに依存する仕様を明示
    if (process.env.NODE_ENV === "production") {
      for (const name of cookieNameList) {
        expect(findCookie(name, setCookies)).toMatch(/Secure/i);
      }
    }

    expect(extractMaxAge(findCookie("session_id", setCookies))).toBe(7 * 24 * 60 * 60);
    expect(extractMaxAge(findCookie("refresh_token", setCookies))).toBe(7 * 24 * 60 * 60);
    expect(extractMaxAge(findCookie("access_token", setCookies))).toBe(15 * 60);
  })

  test("未登録emailで 401", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173"
      },
      body: JSON.stringify({ email: "efjaeofe@example.com", password: "fjaeofje" })

    });

    expect(res.status).toBe(401);

  })

  test(" パスワード不一致で 401 + failed_login_count が加算される", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: "fsdafafsd" })
    });

    expect(res.status).toBe(401);
    const query = await conn.query(`select failed_login_count from users where email = $1`, [testEmail]);
    const failedLoginCount = query.rows[0].failed_login_count;
    expect(failedLoginCount).toBe(1);
  })

  test(" 失敗5回でアカウントロック（locked_until設定）+ 423", async () => {
    let res;
    for (let i = 0; i < 5; i++) {
      res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({ email: testEmail, password: "fsdafafsd" })
      });

    }
    if (res) {
      expect(res.status).toBe(423);
    }
    const query = await conn.query(`select locked_until from users where email = $1`, [testEmail]);
    const lockedUntil = query.rows[0].locked_until;
    expect(lockedUntil).toBeDefined();
  })

  test("ロック中のログイン試行は423", async () => {
    for (let i = 0; i < 5; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({ email: testEmail, password: "fsdafafsd" })
      });

    }
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });

    expect(res.status).toBe(423);

  })

  test("ロック解除後（locked_until経過後）は再度ログイン試行可能", async () => {
    for (let i = 0; i < 5; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({ email: testEmail, password: "fsdafafsd" })
      });
    }

    // locked_untilを過去日時に書き換えてロック解除後の状態を再現
    await conn.query(`update users set locked_until = $1 where email = $2`, [new Date(Date.now() - 1000), testEmail]);

    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });

    expect(res.status).toBe(200);

    const query = await conn.query(`select failed_login_count, locked_until from users where email = $1`, [testEmail]);
    expect(query.rows[0].failed_login_count).toBe(0);
    expect(query.rows[0].locked_until).toBeNull();
  })

  test("同時有効セッション数が5を超える場合、最古セッションが失効する", async () => {
    for (let i = 0; i < 6; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:5173",
        },
        body: JSON.stringify({ email: testEmail, password: testPassword })
      });
    }

    const query1 = await conn.query(
      `select s.revoked_at from sessions s join users u on u.id = s.user_id where u.email = $1 order by s.created_at asc limit 1`,
      [testEmail]
    );
    expect(query1.rows[0].revoked_at).toBeDefined();

  }, 20000)

  test("Origin/Referer不正で 403", async () => {
    const hash = crypto.randomUUID();
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: `http://${hash}:5173`,
      }
    })

    expect(res.status).toBe(403);
  })

  test("Content-Type不正で400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "fefafefae",
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email: testEmail, password: testPassword })
    })
    expect(res.status).toBe(400);
  })

  test("email欠落で400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: `http://localhost:5173`,
      },
      body: {
        email: "fjaeifjaeof",
        password: testPassword
      }
    });

    expect(res.status).toBe(400);

  })

  test("password欠落で400", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: `http://localhost:5173`,
      },
      body: {
        email: testEmail,
        password: 234
      }
    });

    expect(res.status).toBe(400);

  })
})
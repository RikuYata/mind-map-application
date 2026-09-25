import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Server } from "http";
import express from "express";
import { Client } from "pg";

import "dotenv/config";

import { authRouter } from "../../../src/presentation/auth_router";
import { mindMapRouter } from "../../../src/presentation/mindmap_router";
import { nodeRouter } from "../../../src/presentation/node_router";
import { requireMindMapOwner } from "../../../src/presentation/resource_owner";
import { ConnectToDatabase } from "../../../src/dataaccess/connection";
import { JSON_HEADERS, findCookie } from "../auth/test_helpers";

// 所有者認可 (`requireMindMapOwner` / `requireNodeOwner`) のテスト
describe("所有者認可 (requireMindMapOwner / requireNodeOwner)", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  const ownerEmail = `resource-owner-test-owner-${Date.now()}@example.com`;
  const attackerEmail = `resource-owner-test-attacker-${Date.now()}@example.com`;
  const testPassword = "password1234";

  let mindMapA: string; // owner所有、node1を含む
  let mindMapC: string; // owner所有、nodeを含まない
  let node1: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(authRouter);
    app.use(mindMapRouter);
    app.use(nodeRouter);

    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    baseUrl = `http://localhost:${port}`;

    conn = await ConnectToDatabase();

    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: ownerEmail, password: testPassword }),
    });
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: attackerEmail, password: testPassword }),
    });

    const ownerId = (await conn.query(`SELECT id FROM users WHERE email = $1`, [ownerEmail])).rows[0].id;

    mindMapA = (
      await conn.query(`INSERT INTO mind_maps (owner_id, name) VALUES ($1, 'A') RETURNING id`, [ownerId])
    ).rows[0].id;
    mindMapC = (
      await conn.query(`INSERT INTO mind_maps (owner_id, name) VALUES ($1, 'C') RETURNING id`, [ownerId])
    ).rows[0].id;
    node1 = (
      await conn.query(
        `INSERT INTO nodes (mindmap_id, text, parent_id, sort_order) VALUES ($1, 'n1', NULL, 0) RETURNING id`,
        [mindMapA]
      )
    ).rows[0].id;
  });

  afterAll(async () => {
    await conn.query(`DELETE FROM mind_maps WHERE id = ANY($1)`, [[mindMapA, mindMapC]]);
    await conn.query(`DELETE FROM users WHERE email = ANY($1)`, [[ownerEmail, attackerEmail]]);
    await conn.end();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const login = async (email: string) => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email, password: testPassword }),
    });
    const setCookies = res.headers.getSetCookie();
    const cookieHeader = ["session_id", "access_token"]
      .map((name) => findCookie(name, setCookies)!.split(";")[0])
      .join("; ");
    const csrfCookie = findCookie("csrf_token", setCookies)!.split(";")[0];
    const csrfToken = csrfCookie.split("=")[1];
    return { cookieHeader: `${cookieHeader}; ${csrfCookie}`, csrfToken };
  };

  test("req.user.id 未設定（未認証）で401", async () => {
    const res = await fetch(`${baseUrl}/api/mind-maps/${mindMapA}`, { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  test("対象mind_mapが存在しない場合404", async () => {
    const { cookieHeader, csrfToken } = await login(ownerEmail);
    const res = await fetch(`${baseUrl}/api/mind-maps/00000000-0000-0000-0000-000000000000`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
    });
    expect(res.status).toBe(404);
  });

  test("owner_idが一致しないユーザーがアクセスすると403", async () => {
    const { cookieHeader } = await login(attackerEmail);
    const res = await fetch(`${baseUrl}/api/mind-maps/${mindMapA}`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });
    expect(res.status).toBe(403);
  });

  test("owner_id一致で正常に next() が呼ばれる", async () => {
    const { cookieHeader, csrfToken } = await login(ownerEmail);
    const res = await fetch(`${baseUrl}/api/mind-maps/${mindMapA}`, {
      headers: { ...JSON_HEADERS, Cookie: cookieHeader },
    });
    expect(res.status).toBe(200);
  });

  test("requireNodeOwner: mind_map所有者チェック後、nodeがmindmap_id配下に存在しない場合404", async () => {
    const { cookieHeader, csrfToken } = await login(ownerEmail);
    const res = await fetch(`${baseUrl}/api/mind-maps/${mindMapA}/nodes/00000000-0000-0000-0000-000000000000`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
      body: JSON.stringify({ text: "x" }),
    });
    expect(res.status).toBe(404);
  });

  test("requireNodeOwner: 他人のmind_map配下のnode idを流用してもアクセスできない（クロステナント検証）", async () => {
    // ownerは mindMapC を所有するが、node1 は mindMapA 配下のノード
    const { cookieHeader, csrfToken } = await login(ownerEmail);
    const res = await fetch(`${baseUrl}/api/mind-maps/${mindMapC}/nodes/${node1}`, {
      method: "PATCH",
      headers: { ...JSON_HEADERS, Cookie: cookieHeader, "x-csrf-token": csrfToken },
      body: JSON.stringify({ text: "x" }),
    });
    expect(res.status).toBe(404);
  });

  test("DBエラー時は500を返し、詳細を漏らさない", async () => {
    const fakeNext = vi.fn();
    const fakeRes: any = {
      statusCode: 0,
      body: undefined,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: unknown) {
        this.body = payload;
        return this;
      },
    };

    const querySpy = vi.spyOn(Client.prototype, "query").mockRejectedValueOnce(new Error("simulated db failure"));
    try {
      await requireMindMapOwner({ user: { id: "someone" } }, fakeRes, fakeNext, mindMapA);
    } finally {
      querySpy.mockRestore();
    }

    expect(fakeRes.statusCode).toBe(500);
    expect(fakeNext).not.toHaveBeenCalled();
    expect(JSON.stringify(fakeRes.body)).not.toContain("simulated db failure");
  });
});

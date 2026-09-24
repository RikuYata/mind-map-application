import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Server } from "http";
import { Client } from "pg";

import "dotenv/config";

import { setupAuthTestServer, teardownAuthTestServer, VALID_ORIGIN } from "./test_helpers";

// Origin/Referer検証 (`validateBrowserOrigin`) のテスト
// 検証対象は authRouter 内の全ルートに共通適用されるため、/api/auth/register を借りて確認する
describe("Origin/Referer検証 (`validateBrowserOrigin`)", () => {
  let server: Server;
  let baseUrl: string;
  let conn: Client;

  beforeAll(async () => {
    ({ server, baseUrl, conn } = await setupAuthTestServer());
  });

  afterAll(async () => {
    await teardownAuthTestServer({ server, baseUrl, conn });
  });

  test("Origin/Refererどちらも無い場合 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "x@example.com", password: "password123" }),
    });

    expect(res.status).toBe(403);
  });

  test("許可リスト外のOriginで 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://evil.example.com" },
      body: JSON.stringify({ email: "x@example.com", password: "password123" }),
    });

    expect(res.status).toBe(403);
  });

  test("許可リスト内のOriginで通過", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: VALID_ORIGIN },
      body: JSON.stringify({ email: "not-an-email", password: "password123" }),
    });

    // Origin検証を通過し、後段のemailバリデーションで400になることで403でないことを確認する
    expect(res.status).toBe(400);
  });

  test("Originが無くRefererのみ許可リスト内の場合に通過する（fallback挙動の確認）", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Referer: `${VALID_ORIGIN}/register` },
      body: JSON.stringify({ email: "not-an-email", password: "password123" }),
    });

    expect(res.status).toBe(400);
  });

  test("不正なURL文字列（URL構築失敗）で 403", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "not a valid url" },
      body: JSON.stringify({ email: "x@example.com", password: "password123" }),
    });

    expect(res.status).toBe(403);
  });
});

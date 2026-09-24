import type { Server } from "http";
import { Client } from "pg";
import express from "express";

import { authRouter } from "../../../src/presentation/auth_router";
import { ConnectToDatabase } from "../../../src/dataaccess/connection";

export const VALID_ORIGIN = "http://localhost:5173";

export const JSON_HEADERS = {
  "Content-Type": "application/json",
  Origin: VALID_ORIGIN,
};

export const COOKIE_NAMES = ["session_id", "access_token", "refresh_token"] as const;

export const findCookie = (name: string, cookies: string[]) =>
  cookies.find((c) => c.startsWith(`${name}=`));

export const extractMaxAge = (cookie: string | undefined): number => {
  const match = cookie?.match(/Max-Age=(\d+)/i);
  return match ? Number(match[1]) : NaN;
};

export type TestServerContext = {
  server: Server;
  baseUrl: string;
  conn: Client;
};

// authRouterを載せたexpressアプリを起動し、baseUrl/DB接続をまとめて返す
export const setupAuthTestServer = async (): Promise<TestServerContext> => {
  const app = express();
  app.use(express.json());
  app.use(authRouter);

  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://localhost:${port}`;

  const conn = await ConnectToDatabase();

  return { server, baseUrl, conn };
};

export const teardownAuthTestServer = async ({ server, conn }: TestServerContext) => {
  await conn.end();
  await new Promise<void>((resolve) => server.close(() => resolve()));
};

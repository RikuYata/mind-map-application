import cors from "cors";
import express from "express";
import morgan from "morgan";
import path from "path";

import { Client } from 'pg'
import "dotenv/config"

import { nodeRouter } from "./presentation/node_router";


const app = express();
const port = Number(process.env.PORT) || 3000;
const frontendDist = path.join(__dirname, "..", "dist-frontend");

app.use(morgan("dev"));
app.use(cors());
app.use(express.json());

app.use(nodeRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/mind-maps/:mindMapsId", async (req, res) => {
  const { mindMapsId } = req.params;

  const conn = await ConnectToDatabase();
  const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
  if (mindMapRes.rowCount === 0) {
    await conn.end();
    return res.status(404).json({ error: "Mind map not found" });
  }

  const nodesRes = await conn.query(`select * from nodes where mindmap_id = $1`, [mindMapsId]);
  await conn.end();

  const mindMap = mindMapRes.rows[0];
  const mapNodes = nodesRes.rows;

  return res.json({
    id: mindMap.id,
    name: mindMap.name,
    nodes: mapNodes,
  });
});

app.use(express.static(frontendDist));

const sendIndexHtml = (_req: express.Request, res: express.Response) => {
  res.sendFile(path.join(frontendDist, "index.html"));
};

app.get("/", sendIndexHtml);
app.get("/mind-maps/:mindMapsId", sendIndexHtml);

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

async function ConnectToDatabase() {
  const client = await new Client({ connectionString: process.env.DATABASE_URL });
  return await client.connect();
}

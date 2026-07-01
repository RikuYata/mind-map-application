import cors from "cors";
import express from "express";
import morgan from "morgan";
import path from "path";

import { Client } from 'pg'
import "dotenv/config"
import { randomUUID } from "crypto";


//マインドマップデータベース(仮)
let mindMaps = [
  {
    id: "1",
    name: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// ノードデータベース(仮)
let nodes = [
  {
    id: "1",
    mindmap_id: "1",
    text: "demo",
    parent_id: null,
    sort_order: 0,
  },
];

const app = express();
const port = Number(process.env.PORT) || 3000;
const frontendDist = path.join(__dirname, "..", "dist-frontend");

app.use(morgan("dev"));
app.use(cors());
app.use(express.json());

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

app.post("/api/mind-maps/:mindMapsId/nodes", async (req, res) => {
  const { mindMapsId } = req.params;
  const { id, parent_id, text, sort_order } = req.body;

  const conn = await ConnectToDatabase();
  let addNodes;
  try {

    const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
    if (mindMapRes.rowCount === 0) {
      await conn.end();
      return res.status(404).json({ error: "Mind map not found" });
    }

    // - parent_id のノードがそのマップに属するか


    // ノード追加（ID はサーバー側で採番）
    const nodeId = randomUUID()
    addNodes = await conn.query(`insert into nodes (id, mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4, $5)`, [nodeId, mindMapsId, text, parent_id, sort_order]);
  } catch (error) {
    await conn.end();
    return res.status(404).json({ error: "Mind map not found" });
  } finally {
    await conn.end();
  }

  // 4. 201 Created
  return res.status(201).json(addNodes);
});

app.patch("/api/mind-maps/:mindMapsId/nodes/:nodesId", (req, res) => {
  const { mindMapsId, nodesId } = req.params;
  const { text } = req.body;

  // TODO 本来はDBで存在確認
  const node = nodes.find(
    (node) => node.mindmap_id === mindMapsId && node.id === nodesId,
  );
  if (!node) {
    return res.status(404).json({ error: "Node not found" });
  }
  node.text = text;
  return res.status(200).json(node);

})

app.post("/api/mind-maps/:mindMapsId/nodes/:nodesId", (req, res) => {
  const { mindMapsId, nodesId } = req.params;
  // TODO 本来はDBで存在確認
  const mindMap = mindMaps.find((map) => map.id === mindMapsId);

  if (!mindMap) {
    return res.status(404).json({ error: "Mind map not found" });
  }

  // TODO 本来はDBで存在確認
  // 子孫も削除: 削除対象(自身 + 子孫)のIDを収集する
  const idsToRemove = new Set<string>([nodesId]);
  let added = true;
  while (added) {
    added = false;
    for (const node of nodes) {
      if (
        node.mindmap_id === mindMapsId &&
        node.parent_id !== null &&
        idsToRemove.has(node.parent_id) &&
        !idsToRemove.has(node.id)
      ) {
        idsToRemove.add(node.id);
        added = true;
      }
    }
  }

  nodes = nodes.filter((node) => {
    if (node.mindmap_id !== mindMapsId) {
      return true;
    }
    return !idsToRemove.has(node.id);
  });

  //PEND DEBUG: デバッグ用レスポンス。本番では res.status(204).end() に戻す
  return res.status(200).json({
    removed_ids: [...idsToRemove],
    remaining_nodes: nodes.filter((node) => node.mindmap_id === mindMapsId),
  });
})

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

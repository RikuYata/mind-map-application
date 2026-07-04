import cors from "cors";
import express from "express";
import morgan from "morgan";
import path from "path";

import { Client } from 'pg'
import "dotenv/config"
import { randomUUID } from "crypto";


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

    // PEND フロント側のparent_idとサーバー側で採番されたparent_idが異なるためparent_idがないとなりエラーが返されてしまう。
    // // - parent_id のノードがそのマップに属するか
    // const query2 = await conn.query(`select * from nodes where parent_id = $1`, [parent_id]);
    // if (query2.rowCount === 0) {
    //   await conn.end();
    //   return res.status(404).json({ error: `The node whose parent_id is ${parent_id} is not found ` });
    // }

    // PEND ノード追加時クライアント側のIDをサーバー側で生成したものに反映させていないため不整合が起きる。
    // // ノード追加（ID はサーバー側で採番）
    // const nodeId = randomUUID()
    // addNodes = await conn.query(`insert into nodes (id, mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4, $5)`, [id, mindMapsId, text, parent_id, sort_order]);

    addNodes = await conn.query(`insert into nodes (id, mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4, $5)`, [id, mindMapsId, text, parent_id, sort_order]);
  } catch (error) {
    await conn.end();
    return res.status(404).json({ error: "Mind map not found" });
  } finally {
    await conn.end();
  }

  // 4. 201 Created
  return res.status(201).json(addNodes);
});

app.patch("/api/mind-maps/:mindMapsId/nodes/:nodesId", async (req, res) => {
  console.log("a");
  const { mindMapsId, nodesId } = req.params;
  const { text } = req.body;

  const conn = await ConnectToDatabase();
  let editText;
  try {
    const query1 = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
    if (query1.rowCount === 0) {
      await conn.end();
      return res.status(404).json({ error: "Mind map not found" });
    }

    // テキスト編集
    editText = await conn.query(`update nodes set text = $1 where id = $2`, [text, nodesId]);
  } catch (error) {
    await conn.end();

    return res.status(404).json({ error });
  } finally {
    await conn.end();
  }

  return res.status(200).json(editText);

})

app.delete("/api/mind-maps/:mindMapsId/nodes/:nodesId", async (req, res) => {
  const { mindMapsId, nodesId } = req.params;

  const conn = await ConnectToDatabase();
  let deleteNodes;
  try {
    const query1 = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
    if (query1.rowCount === 0) {
      await conn.end();
      return res.status(404).json({ error: "Mind map not found" });
    }

    deleteNodes = await conn.query(`delete from nodes where id = $2 AND mindmap_id = $1 RETURNING id`, [mindMapsId, nodesId]);
  } catch (error) {
    await conn.end();
    return res.status(404).json(error);
  }
  finally {
    conn.end();
  }

  //PEND DEBUG: デバッグ用レスポンス。本番では res.status(204).end() に戻す
  return res.status(200).json(deleteNodes);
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

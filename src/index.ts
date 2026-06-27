import cors from "cors";
import express from "express";
import morgan from "morgan"

//マインドマップデータベース(仮)
const mindMaps = [
  {
    id: "1",
    name: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// ノードデータベース(仮)
const nodes = [
  {
    id: "1",
    mindmap_id: "1",
    text: "中心トピック",
    parent_id: null,
    sort_order: 0,
  },
];

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(morgan("dev"));
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/mind-maps/:mindMapsId/nodes", (req, res) => {
  console.log("ノード追加がサーバー側に届きました");
  const { mindMapsId } = req.params;
  const { parent_id, text, sort_order } = req.body;

  // 2. 本来は DB で存在確認
  // - mindMapsId のマップがあるか
  // - parent_id のノードがそのマップに属するか
  // 3. 新ノード作成（ID はサーバー側で採番）
  const newNode = {
    id: crypto.randomUUID(), // 本番は DB の DEFAULT gen_random_uuid() 等
    mindmap_id: mindMapsId,
    text: text,
    parent_id: parent_id,
    sort_order: sort_order,
  };

  nodes.push(newNode);
  // 4. 201 Created
  return res.status(201).json(nodes);
})

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

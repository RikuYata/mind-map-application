import cors from "cors";
import express from "express";
import morgan from "morgan";
import path from "path";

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

app.get("/api/mind-maps/:mindMapsId", (req, res) => {
  const { mindMapsId } = req.params;
  const mindMap = mindMaps.find((map) => map.id === mindMapsId);

  if (!mindMap) {
    return res.status(404).json({ error: "Mind map not found" });
  }

  const mapNodes = nodes.filter((node) => node.mindmap_id === mindMapsId);

  return res.json({
    id: mindMap.id,
    name: mindMap.name,
    nodes: mapNodes,
  });
});

app.post("/api/mind-maps/:mindMapsId/nodes", (req, res) => {
  const { mindMapsId } = req.params;
  const { parent_id, text, sort_order } = req.body;

  // TODO 2. 本来は DB で存在確認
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

import express from "express"
import { Client } from "pg"

export const mindMapRouter = express.Router();

mindMapRouter.get("/api/mind-maps/:mindMapsId", async (req, res) => {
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

async function ConnectToDatabase() {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    return client;
}
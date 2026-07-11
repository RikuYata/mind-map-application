import express from "express"
import { Client } from "pg"
import { MindMapGateway } from "../dataaccess/mindmap_gateway";

export const mindMapRouter = express.Router();

const mindmapGateway = new MindMapGateway();

mindMapRouter.get("/api/mind-maps/:mindMapsId", async (req, res) => {
    const { mindMapsId } = req.params;

    const conn = await ConnectToDatabase();

    try {
        const result = await mindmapGateway.find(conn, mindMapsId);
        if (!result) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(200).json({ result });

    } catch (error) {
        conn.end();
        return res.status(404).json({ error });

    } finally {
        conn.end();
        return res.status(404).json();
    }

});

async function ConnectToDatabase() {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    return client;
}
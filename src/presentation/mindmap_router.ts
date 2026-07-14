import express from "express"
import { Client } from "pg"
import { MindMapGateway } from "../dataaccess/mindmap_gateway";
import { error } from "console";

export const mindMapRouter = express.Router();

const mindmapGateway = new MindMapGateway();

mindMapRouter.get("/api/mind-maps", async (req, res) => {
    const conn = await ConnectToDatabase();
    try {
        const result = await mindmapGateway.findAll(conn);
        if (!result) {
            return res.status(500).json({ error: "Mind map not found" });
        }

        return res.status(200).json(result);

    } catch (error) {
        return res.status(404).json({ error });

    } finally {
        await conn.end();
    }
})

mindMapRouter.get("/api/mind-maps/:mindMapsId", async (req, res) => {
    const { mindMapsId } = req.params;

    const conn = await ConnectToDatabase();

    try {
        const result = await mindmapGateway.find(conn, mindMapsId);
        if (!result) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(200).json(result);

    } catch (error) {
        return res.status(404).json({ error: "Internal server error" });

    } finally {
        await conn.end();
    }

});

mindMapRouter.post("/api/mind-maps", async (req, res) => {
    const { name } = req.body;

    if (typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({ error: "name is required" });
    }

    const conn = await ConnectToDatabase();

    try {
        const result = await mindmapGateway.create(conn, name);
        if (!result) {
            return res.status(500).json({ error: "Failed to create mind map" });
        }

        return res.status(201).json(result);
    } catch (error) {
        return res.status(404).json({ error });
    } finally {
        await conn.end();
    }
})

mindMapRouter.delete("/api/mind-maps/:mindMapsId", async (req, res) => {
    const { mindMapsId } = req.params;
    const conn = await ConnectToDatabase();
    try {
        const result = await mindmapGateway.delete(conn, mindMapsId);
        if (!result) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(204).json(result);
    } catch (error) {
        return res.status(404).json({ error });
    } finally {
        await conn.end();
    }
})

mindMapRouter.patch("/api/mind-maps/:mindMapsId", async (req, res) => {
    const { mindMapsId } = req.params;
    const { name } = req.body;

    const conn = await ConnectToDatabase();
    try {
        const result = await mindmapGateway.updateName(conn, mindMapsId, name);
        if (!result) {
            return res.status(404).json({ error: "Mind map not found" });
        }
        return res.status(200).json(result);
    } catch (error) {
        return res.status(404).json({ error });
    } finally {
        await conn.end();
    }
})

async function ConnectToDatabase() {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    return client;
}
import express from "express"

import { MindMapGateway } from "../dataaccess/mindmap_gateway";
import { ConnectToDatabase } from "../dataaccess/connection";
import { requireAuthSession, requireValidSession } from "./auth_router";

export const mindMapRouter = express.Router();

const mindmapGateway = new MindMapGateway();

mindMapRouter.use("/api/mind-maps", requireAuthSession, requireValidSession);

// 認可処理　マインドマップの所持者であるか検証
const requireMindMapOwner = async (req: any, res: any, next: any) => {
    if (!req.user?.id) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    const { mindMapsId } = req.params;
    const conn = await ConnectToDatabase();

    try {
        const exists = await conn.query(
            `SELECT owner_id FROM mind_maps WHERE id = $1`,
            [mindMapsId]
        );

        if (exists.rowCount === 0) {
            return res.status(404).json({ message: "Mind map not found" });
        }

        const isOwner = exists.rows[0].owner_id === req.user.id;
        if (!isOwner) {
            return res.status(403).json({ message: "Forbidden" });
        }

        return next();
    } finally {
        await conn.end();
    }
};

mindMapRouter.use("/api/mind-maps/:mindMapsId", requireMindMapOwner);

mindMapRouter.get("/api/mind-maps", async (req: any, res: any) => {
    const ownerId = req.user.id;
    const conn = await ConnectToDatabase();
    try {
        const result = await mindmapGateway.findAll(conn, ownerId);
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

mindMapRouter.post("/api/mind-maps", async (req: any, res: any) => {
    const { name } = req.body;
    const userId = req.user.id;

    if (typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({ error: "name is required" });
    }

    const conn = await ConnectToDatabase();

    try {
        const result = await mindmapGateway.create(conn, name, userId);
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
import express from "express";
import { Client } from 'pg'

import { NodeGateway } from "../dataaccess/node_gateway";

export const nodeRouter = express.Router();

const nodeGateWay: NodeGateway = new NodeGateway();


nodeRouter.post("/api/mind-maps/:mindMapsId/nodes", async (req, res) => {
    const { mindMapsId } = req.params;
    const { id, parent_id, text, sort_order } = req.body;

    if (typeof id !== "string" || id.trim().length === 0) {
        return res.status(400).json({ error: "id is required" });
    }
    if (typeof parent_id !== "string" || parent_id.trim().length === 0) {
        return res.status(400).json({ error: "parent_id is required" });
    }
    if (typeof text !== "string") {
        return res.status(400).json({ error: "text is required" });
    }
    if (typeof sort_order !== "number" || !Number.isInteger(sort_order)) {
        return res.status(400).json({ error: "sort_order must be an integer" });
    }

    const conn = await ConnectToDatabase();
    try {
        const addNodes = await nodeGateWay.insert(conn, mindMapsId, id, text, parent_id, sort_order);

        if (!addNodes) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(201).json(addNodes);
    } finally {
        await conn.end();
    }
});

nodeRouter.patch("/api/mind-maps/:mindMapsId/nodes/:nodesId", async (req, res) => {
    const { mindMapsId, nodesId } = req.params;
    const { text } = req.body;

    if (typeof text !== "string") {
        return res.status(400).json({ error: "text is required" });
    }

    const conn = await ConnectToDatabase();
    try {
        const editText = await nodeGateWay.edit(conn, mindMapsId, nodesId, text);
        if (!editText) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(200).json(editText);

    } catch (error) {

    } finally {
        await conn.end();
    }

})

nodeRouter.delete("/api/mind-maps/:mindMapsId/nodes/:nodesId", async (req, res) => {
    const { mindMapsId, nodesId } = req.params;

    const conn = await ConnectToDatabase();
    try {
        const deleteNodes = await nodeGateWay.delete(conn, mindMapsId, nodesId);
        if (!deleteNodes) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(204).end();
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
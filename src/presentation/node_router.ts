import express from "express";
import { Client } from 'pg'

import { randomUUID } from "crypto";

import { NodeGateway } from "../dataaccess/node_gateway";
import { error } from "console";
import { noDeprecation } from "process";

export const nodeRouter = express.Router();

const nodeGateWay: NodeGateway = new NodeGateway();


nodeRouter.post("/api/mind-maps/:mindMapsId/nodes", async (req, res) => {
    const { mindMapsId } = req.params;
    const { id, parent_id, text, sort_order } = req.body;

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

    const conn = await ConnectToDatabase();
    try {
        const editText = nodeGateWay.edit(conn, mindMapsId, nodesId, text);
        if (!editText) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(200).json(editText);

    } catch (error) {
        await conn.end();
        return res.status(404).json({ error });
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

        //PEND DEBUG: デバッグ用レスポンス。本番では res.status(204).end() に戻す
        return res.status(200).json(deleteNodes);
    } catch (error) {
        await conn.end();
        return res.status(404).json({ error });
    }
    finally {
        conn.end();
    }

})

async function ConnectToDatabase() {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    return client;
}
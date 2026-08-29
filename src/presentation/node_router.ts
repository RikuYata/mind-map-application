import express, { NextFunction } from "express";

import { NodeGateway } from "../dataaccess/node_gateway";
import { ConnectToDatabase } from "../dataaccess/connection";
import { requireAuthSession, requireValidSession } from "./auth_router";
import { requireMindMapOwner as requireMindMapOwnerCheck, requireNodeOwner as requireNodeOwnerCheck } from "./resource_owner";

export const nodeRouter = express.Router();

const nodeGateWay: NodeGateway = new NodeGateway();
const maxSortOrder = 2147483647;

nodeRouter.use(requireAuthSession, requireValidSession);

// マインドマップの所有者であるかの認可ミドルウェア
const requireMindMapOwner = async (req: any, res: any, next: NextFunction) => {
    return requireMindMapOwnerCheck(req, res, next, req.params.mindMapsId);
};

// nodeの所有者であるかの認可ミドルウェア（マップ所有者 + 対象ノードの存在確認）
const requireNodeOwner = async (req: any, res: any, next: NextFunction) => {
    const { mindMapsId, nodesId } = req.params;
    return requireNodeOwnerCheck(req, res, next, mindMapsId, nodesId);
};

nodeRouter.post("/api/mind-maps/:mindMapsId/nodes", requireMindMapOwner, async (req, res) => {
    const { mindMapsId } = req.params;
    const { parent_id, text, sort_order } = req.body;

    if (typeof parent_id !== "string" || parent_id.trim().length === 0) {
        return res.status(400).json({ error: "parent_id is required" });
    }
    if (typeof text !== "string") {
        return res.status(400).json({ error: "text is required" });
    }
    if (typeof sort_order !== "number" || !Number.isSafeInteger(sort_order) || sort_order < 0 || sort_order > maxSortOrder) {
        return res.status(400).json({ error: "sort_order must be an integer between 0 and 2147483647" });
    }

    const conn = await ConnectToDatabase();
    try {
        const addNodes = await nodeGateWay.insert(conn, mindMapsId, text, parent_id, sort_order);

        if (!addNodes) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(201).json(addNodes);
    } finally {
        await conn.end();
    }
});

nodeRouter.patch("/api/mind-maps/:mindMapsId/nodes/:nodesId", requireNodeOwner, async (req, res) => {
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
        return res.status(500).json({ error: "Internal server error" });
    } finally {
        await conn.end();
    }

})

nodeRouter.delete("/api/mind-maps/:mindMapsId/nodes/:nodesId", requireNodeOwner, async (req, res) => {
    const { mindMapsId, nodesId } = req.params;

    const conn = await ConnectToDatabase();
    try {
        const deleteNodes = await nodeGateWay.delete(conn, mindMapsId, nodesId);
        if (!deleteNodes) {
            return res.status(404).json({ error: "Mind map not found" });
        }

        return res.status(204).end();
    } catch (error) {
        return res.status(500).json({ error: "Internal server error" });
    } finally {
        await conn.end();
    }
})
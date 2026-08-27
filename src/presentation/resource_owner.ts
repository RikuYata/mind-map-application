import { NextFunction, Response } from "express";

import { ConnectToDatabase } from "../dataaccess/connection";

// マインドマップ所有者を検証し、nodesId 指定時は対象ノードの存在も確認する
export const requireResourceOwner = async (
  req: any,
  res: Response,
  next: NextFunction,
  mindMapsId: string,
  nodesId?: string
) => {
  if (!req.user?.id) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const conn = await ConnectToDatabase();

  try {
    const mindMapRes = await conn.query(
      `SELECT owner_id FROM mind_maps WHERE id = $1`,
      [mindMapsId]
    );

    if (mindMapRes.rowCount === 0) {
      return res.status(404).json({ message: "Mind map not found" });
    }

    const isOwner = mindMapRes.rows[0].owner_id === req.user.id;
    if (!isOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (nodesId) {
      const nodeRes = await conn.query(
        `SELECT id FROM nodes WHERE id = $1 AND mindmap_id = $2`,
        [nodesId, mindMapsId]
      );

      if (nodeRes.rowCount === 0) {
        return res.status(404).json({ message: "Node not found" });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    await conn.end();
  }
};

import { Client } from "pg";

import { MindMapRecord } from "./mindmap_record";

export class MindMapGateway {
    async find(conn: Client, mindMapsId: string): Promise<MindMapRecord | undefined> {
        try {
            const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (mindMapRes.rowCount === 0) {
                return undefined;
            }

            const nodesRes = await conn.query(`select * from nodes where mindmap_id = $1`, [mindMapsId]);
            if (nodesRes.rowCount == 0) {
                return undefined;
            }

            const mindMap = mindMapRes.rows[0];
            const mapNodes = nodesRes.rows;

            return new MindMapRecord(
                mindMap['id'],
                mindMap['name'],
                mindMap['created_at'],
                mindMap['updated_at'],
                mapNodes
            );
        }
        catch (error) {
            return undefined;
        }
    }

    async create(conn: Client, name: string, rootNodeId: string): Promise<MindMapRecord | undefined> {
        try {

            // マインドマップ作成
            const createMindmap = await conn.query(`insert into mind_maps (name) values ($1) returning *`, [name]);
            if (createMindmap.rowCount === 0) {
                return undefined;
            }

            // ルートノード作成
            const mindMap = createMindmap.rows[0];
            const createNode = await conn.query(`insert into nodes (id, mindmap_id, text) values ($1, $2, $3) returning *`, [rootNodeId, mindMap['id'], mindMap['text']]);
            if (createNode.rowCount === 0) {
                return undefined;
            }
            const rootNode = createNode.rows[0];

            return new MindMapRecord(
                mindMap['id'],
                mindMap['name'],
                mindMap['created_at'],
                mindMap['updated_at'],
                [...rootNode]
            );
        }
        catch (error) {
            return undefined;
        }
    }

}
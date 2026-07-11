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

}
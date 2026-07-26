import { Client } from "pg";

import { NodeRecord } from "./node_record";
export class NodeGateway {
    async insert(conn: Client, mindMapsId: string, text: string, parentId: string, sortOrder: number): Promise<NodeRecord | undefined> {
        try {
            await conn.query(`BEGIN`);

            const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (mindMapRes.rowCount === 0) {
                await conn.query(`ROLLBACK`);
                return undefined;
            }

            const siblingCountRes = await conn.query(
                `select count(*)::int as count from nodes where mindmap_id = $1 and parent_id is not distinct from $2`,
                [mindMapsId, parentId]
            );
            const siblingCount = siblingCountRes.rows[0]['count'];
            const normalizedSortOrder = Math.min(sortOrder, siblingCount);

            await conn.query(
                `update nodes set sort_order = sort_order + 1 where mindmap_id = $1 and parent_id is not distinct from $2 and sort_order >= $3`,
                [mindMapsId, parentId, normalizedSortOrder]
            );

            // idはDB側で自動生成
            const addNodes = await conn.query(`insert into nodes (mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4) RETURNING *`, [mindMapsId, text, parentId, normalizedSortOrder]);
            await conn.query(`COMMIT`);
            const record = addNodes.rows[0];
            return new NodeRecord(
                record['id'],
                record['mindmap_id'],
                record['text'],
                record['parent_id'],
                record['sort_order']
            );
        } catch (error) {
            await conn.query(`ROLLBACK`);
            throw new Error(`Failed to insert node: ${error}`);
        }
    }

    async edit(conn: Client, mindMapsId: string, nodeId: string, text: string): Promise<NodeRecord | undefined> {
        try {
            const query1 = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (query1.rowCount === 0) {
                return undefined;
            }

            // テキスト編集
            const editText = await conn.query(`update nodes set text = $1 where id = $2 returning *`, [text, nodeId]);
            if (editText.rowCount === 0) {
                return undefined;
            }
            const record = editText.rows[0];
            return new NodeRecord(
                record['id'],
                record['mindmap_id'],
                record['text'],
                record['parent_id'],
                record['sort_order']
            );
        } catch (error) {
            throw new Error(`Failed to edit node: ${error}`);
        }
    }

    async delete(conn: Client, mindMapsId: string, nodeId: string): Promise<NodeRecord | undefined> {

        try {
            await conn.query(`BEGIN`);

            const query1 = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (query1.rowCount === 0) {
                await conn.query(`ROLLBACK`);
                return undefined;
            }

            const targetNodeRes = await conn.query(`select * from nodes where id = $2 AND mindmap_id = $1`, [mindMapsId, nodeId]);
            if (targetNodeRes.rowCount === 0) {
                await conn.query(`ROLLBACK`);
                return undefined;
            }

            const targetNode = targetNodeRes.rows[0];
            await conn.query(`delete from nodes where id = $2 AND mindmap_id = $1`, [mindMapsId, nodeId]);

            await conn.query(
                `update nodes set sort_order = sort_order - 1 where mindmap_id = $1 and parent_id is not distinct from $2 and sort_order > $3`,
                [mindMapsId, targetNode['parent_id'], targetNode['sort_order']]
            );

            await conn.query(`COMMIT`);
            return new NodeRecord(
                targetNode['id'],
                targetNode['mindmap_id'],
                targetNode['text'],
                targetNode['parent_id'],
                targetNode['sort_order']
            );

        } catch (error) {
            await conn.query(`ROLLBACK`);
            throw new Error(`Failed to delete node: ${error}`);
        }
    }
}
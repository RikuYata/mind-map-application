import { Client } from "pg";

import { NodeRecord } from "./node_record";
export class NodeGateway {
    async insert(conn: Client, mindMapsId: string, text: string, parentId: string, sortOrder: number): Promise<NodeRecord | undefined> {
        try {

            const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (mindMapRes.rowCount === 0) {
                return undefined;
            }

            // PEND フロント側のparent_idとサーバー側で採番されたparent_idが異なるためparent_idがないとなりエラーが返されてしまう。
            // // - parent_id のノードがそのマップに属するか
            // const query2 = await conn.query(`select * from nodes where parent_id = $1`, [parent_id]);
            // if (query2.rowCount === 0) {
            //   await conn.end();
            //   return res.status(404).json({ error: `The node whose parent_id is ${parent_id} is not found ` });
            // }

            // idはDB側で自動生成
            const addNodes = await conn.query(`insert into nodes (mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4) RETURNING *`, [mindMapsId, text, parentId, sortOrder]);
            const record = addNodes.rows[0];
            return new NodeRecord(
                record['id'],
                record['mindmap_id'],
                record['text'],
                record['parent_id'],
                record['sort_order']
            );
        } catch (error) {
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
            const query1 = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (query1.rowCount === 0) {
                return undefined;
            }

            const deleteNodes = await conn.query(`delete from nodes where id = $2 AND mindmap_id = $1 RETURNING *`, [mindMapsId, nodeId]);
            if (deleteNodes.rowCount === 0) {
                return undefined;
            }
            const record = deleteNodes.rows[0];
            return new NodeRecord(
                record['id'],
                record['mindmap_id'],
                record['text'],
                record['parent_id'],
                record['sort_order']
            );

        } catch (error) {
            throw new Error(`Failed to delete node: ${error}`);
        }
    }
}
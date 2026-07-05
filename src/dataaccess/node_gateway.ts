import { Client } from "pg";

export class NodeGateway {
    async insert(conn: Client, mindMapsId: string, nodeId: string, text: string, parentId: string, sortOrder: number) {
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

            // PEND ノード追加時クライアント側のIDをサーバー側で生成したものに反映させていないため不整合が起きる。
            // // ノード追加（ID はサーバー側で採番）
            // const nodeId = randomUUID()
            // addNodes = await conn.query(`insert into nodes (id, mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4, $5)`, [id, mindMapsId, text, parent_id, sort_order]);

            const addNodes = await conn.query(`insert into nodes (id, mindmap_id, text , parent_id , sort_order) values ($1, $2, $3, $4, $5)`, [nodeId, mindMapsId, text, parentId, sortOrder]);
            return
        } catch (error) {
            return undefined;
        }
    }
}
import { Client } from "pg";
import { randomUUID } from "crypto";

import { MindMapRecord } from "./mindmap_record";
import { NodeRecord } from "./node_record";

export class MindMapGateway {
    async find(conn: Client, mindMapsId: string): Promise<MindMapRecord | undefined> {
        try {
            const mindMapRes = await conn.query(`select * from mind_maps where id = $1`, [mindMapsId]);
            if (mindMapRes.rowCount === 0) {
                return undefined;
            }

            const nodesRes = await conn.query(`select * from nodes where mindmap_id = $1`, [mindMapsId]);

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

    async findAll(conn: Client, ownerId: string): Promise<MindMapRecord[] | undefined> {
        try {
            const mindMapsRes = await conn.query(`select * from mind_maps where owner_id = $1`, [ownerId]);
            if (mindMapsRes.rowCount === 0) {
                return [];
            }

            // 一覧取得ではノードは不要、データを軽くするために空のノードを返す
            const mindMaps = mindMapsRes.rows.map((mindMap) => {
                return new MindMapRecord(
                    mindMap['id'],
                    mindMap['name'],
                    mindMap['created_at'],
                    mindMap['updated_at'],
                    []
                );
            });

            return mindMaps;

        }
        catch (error) {
            return undefined;
        }
    }

    async create(conn: Client, name: string, userId: string): Promise<MindMapRecord | undefined> {
        try {

            // マインドマップ作成
            const createMindmap = await conn.query(`insert into mind_maps (name, owner_id) values ($1, $2) returning *`, [name, userId]);
            if (createMindmap.rowCount === 0) {
                return undefined;
            }

            // ルートノード作成
            const mindMap = createMindmap.rows[0];
            const rootNodeId = randomUUID();
            const createNode = await conn.query(`insert into nodes (id, mindmap_id, text) values ($1, $2, $3) returning *`, [rootNodeId, mindMap['id'], name]);
            if (createNode.rowCount === 0) {
                return undefined;
            }
            const rootNode = createNode.rows[0];

            return new MindMapRecord(
                mindMap['id'],
                mindMap['name'],
                mindMap['created_at'],
                mindMap['updated_at'],
                [rootNode]
            );
        }
        catch (error) {
            return undefined;
        }
    }

    async delete(conn: Client, mindMapsId: string): Promise<MindMapRecord | undefined> {
        try {
            // マインドマップ削除
            const deleteMindmap = await conn.query(`delete from mind_maps where id = $1 returning *`, [mindMapsId]);
            if (deleteMindmap.rowCount == 0) {
                return undefined;
            }

            const mindMap = deleteMindmap.rows[0];
            // nodes は FK の ON DELETE CASCADE で自動削除される
            const nodes: NodeRecord[] = [];

            return new MindMapRecord(
                mindMap['id'],
                mindMap['name'],
                mindMap['created_at'],
                mindMap['updated_at'],
                nodes
            );
        } catch (error) {
            return undefined;
        }

    }

    async updateName(conn: Client, mindMapsId: string, name: string): Promise<MindMapRecord | undefined> {
        try {
            const updateMindmapName = await conn.query(`update mind_maps set name = $1 where id = $2 returning *`, [name, mindMapsId]);
            if (updateMindmapName.rowCount == 0) {
                return undefined;
            }

            const mindMap = updateMindmapName.rows[0];

            return new MindMapRecord(
                mindMap['id'],
                mindMap['name'],
                mindMap['created_at'],
                mindMap['updated_at'],
                []
            );
        } catch (error) {
            return undefined;
        }
    }

}
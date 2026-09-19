export class NodeRecord {
    constructor(private _id: string, private _mindmapId: string, private _text: string, private _parentId: string, private _sortOrder: number) { }

    async insert(mindMapsId: string, nodeId: string, text: string, sortOrder: number) {

    }

    toJSON() {
        return {
            id: this._id,
            mindmap_id: this._mindmapId,
            text: this._text,
            parent_id: this._parentId,
            sort_order: this._sortOrder,
        };
    }
}
import { NodeRecord } from "./node_record";

export class MindMapRecord {
    constructor(private _id: string, private _name: string, private _createdAt: string, private _updatedAt: string, private _nodes: NodeRecord[]) { }

    toJSON() {
        return {
            id: this._id,
            name: this._name,
            createdAt: this._createdAt,
            updatedAt: this._updatedAt,
            nodes: this._nodes,
        };
    }

}
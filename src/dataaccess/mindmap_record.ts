import { NodeRecord } from "./node_record";

export class MindMapRecord {
    constructor(private _id: string, private _name: string, private _createdAt: string, private _updatedAt: string, _nodes: NodeRecord[]){}

}
import MindElixir from "mind-elixir";
import "mind-elixir/style.css";
import "./style.css";
import { METHODS } from "node:http";

const mind = new MindElixir({
  el: "#map",
  direction: MindElixir.LEFT,
  draggable: true,
  contextMenu: true,
  toolBar: true,
  nodeMenu: true,
  keypress: true,
});

mind.init(MindElixir.new("中心トピック"));
const data = mind.getData();
console.log(data);

// ノードのテキスト変更時

mind.bus.addListener('operation', (operation) =>{
  // ノード追加時
  if(operation.name == "addChild")
    {
      console.log("ノードが追加されたよ");
      const sortOrder =
      operation.obj.parent?.children[0].
      const response =  AddNode(
        operation.obj.id,
        operation.obj.parent?.id,
        operation.obj.topic,
        operation.obj.parent?.children.
      )





    }
  if(operation.name == "removeNodes")
    {
      console.log("ノードが削除されたよ");
    }
})

// ノード削除時


async function AddNode(
  mindMapId: string,
  parentId: string | null,
  text: string,
  sortOrder: number,
)
{
  const response = await fetch(`api/mind-maps/${mindMapId}/nodes`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        parent_id: parentId,
        text,
        sort_order: sortOrder
      })
    });

    if(!response.ok)
    {
      throw new Error(`ノード追加に失敗: ${response.status}`);
    }

    return response;
}
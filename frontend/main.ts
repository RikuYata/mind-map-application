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

mind.bus.addListener('operation', (operation) => {
  // ノード追加時
  if (operation.name == "addChild") {

    console.log("ノードが追加されたよ");
    // → parent_id / text / 追加位置をサーバーへPOST
    const parentId = operation.obj.parent?.id;
    const text = operation.obj.topic;
    const sortOrder = operation.obj.parent?.children?.indexOf(operation.obj);
    const response = AddNode(
      "1",
      parentId,
      text,
      sortOrder,
    );

    // → クライアント側のノードID等を正式値に同期
    console.log(response);



  }
  if (operation.name == "removeNodes") {
    console.log("ノードが削除されたよ");
  }
})

// ノード削除時


async function AddNode(
  mindMapId: string,
  parentId: string | undefined,
  text: string,
  sortOrder: number | undefined,
) {
  console.log(parentId, sortOrder);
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

  if (!response.ok) {
    throw new Error(`ノード追加に失敗: ${response.status}`);
  }

  return response.json();
}
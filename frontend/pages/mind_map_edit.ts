import MindElixir from "mind-elixir";
import "mind-elixir/style.css";
import { renderAppShell } from "./app_shell";

type ApiNode = {
  id: string;
  text: string;
  parent_id: string | null;
  sort_order: number;
};

type MindMapResponse = {
  id: string;
  name: string;
  nodes: ApiNode[];
};

function getMindMapIdFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/mind-maps\/([^/]+)$/);
  return match?.[1] ?? null;
}

function buildMindElixirData(nodes: ApiNode[]) {
  const root = nodes.find((node) => node.parent_id === null);
  if (!root) {
    return MindElixir.new("中心トピック");
  }

  const nodeMap = new Map(
    nodes.map((node) => [
      node.id,
      {
        topic: node.text,
        id: node.id,
        children: [] as Array<{ topic: string; id: string; children: unknown[] }>,
      },
    ]),
  );

  for (const node of nodes) {
    if (!node.parent_id) {
      continue;
    }

    const parent = nodeMap.get(node.parent_id);
    const current = nodeMap.get(node.id);
    if (parent && current) {
      parent.children.push(current);
    }
  }

  for (const node of nodes) {
    if (!node.parent_id) {
      continue;
    }

    const parent = nodeMap.get(node.parent_id);
    if (!parent) {
      continue;
    }

    parent.children.sort((a, b) => {
      const aOrder = nodes.find((item) => item.id === a.id)?.sort_order ?? 0;
      const bOrder = nodes.find((item) => item.id === b.id)?.sort_order ?? 0;
      return aOrder - bOrder;
    });
  }

  const rootData = nodeMap.get(root.id);
  if (!rootData) {
    return MindElixir.new("中心トピック");
  }

  return {
    nodeData: {
      ...rootData,
      root: true,
    },
  } as ReturnType<typeof MindElixir.new>;
}

async function loadMindMap(mindMapId: string): Promise<MindMapResponse> {
  const response = await fetch(`/api/mind-maps/${mindMapId}`);
  if (!response.ok) {
    throw new Error(`マインドマップの取得に失敗: ${response.status}`);
  }

  return response.json();
}

async function AddNode(
  mindMapId: string,
  parentId: string | undefined,
  text: string,
  sortOrder: number | undefined,
) {
  const response = await fetch(`/api/mind-maps/${mindMapId}/nodes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      parent_id: parentId,
      text,
      sort_order: sortOrder ?? 0,
    }),
  });

  if (!response.ok) {
    throw new Error(`ノード追加に失敗: ${response.status}`);
  }

  return response.json();
}

async function RemoveNode(
  mindMapId: string,
  nodeId: string
) {
  const response = await fetch(`/api/mind-maps/${mindMapId}/nodes/${nodeId}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`ノード削除に失敗: ${response.status}`);
  }

  return response.json();
}

async function EditNodeText(
  mindMapId: string,
  nodeId: string,
  editText: string
) {
  const response = await fetch(`/api/mind-maps/${mindMapId}/nodes/${nodeId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      {
        text: editText
      })
  });

  if (!response.ok) {
    throw new Error(`ノードのテキスト編集に失敗: ${response.status}`);
  }

  return response.json();
}

function setupOperationListener(mind: MindElixir, mindMapId: string) {
  mind.bus.addListener("operation", async (operation) => {
    if (operation.name === "addChild") {
      const id = operation.obj.id;
      const parentId = operation.obj.parent?.id;
      const text = operation.obj.topic;
      const sortOrder = operation.obj.parent?.children?.indexOf(operation.obj);

      // サーバー側でノードIDを採番する。フロントとサーバーの処理を不可分にするため。
      try {
        const node = await AddNode(mindMapId, parentId, text, sortOrder);
        operation.obj.id = node.id;
      }
      catch (error) {
        mind.undo();
        // エラー表示
        alert("ノードの追加に失敗しました。");
      }

    }

    if (operation.name === "removeNodes") {
      // 複数ノード選択削除は無効化: UIを元に戻してAPIは呼ばない
      if (operation.objs.length > 1) {
        mind.undo();
        return;
      }
      const nodeId = operation.objs[0]?.id;
      //PEND リリースでは await 不要。MindElixir が UI を先に更新済みで再描画も予定がないため、fire-and-forget の方が速い
      await RemoveNode(mindMapId, nodeId);
    }

    if (operation.name === "finishEdit") {
      // テキストの編集が完了した
      // 具体的な動作: テキスト編集後 Enter, Tab, カーソルを外に移す 
      const nodeId = operation.obj.id;
      const editText = operation.obj.topic;

      await EditNodeText(mindMapId, nodeId, editText);
    }
  });
}

export async function init() {
  const mindMapId = getMindMapIdFromUrl();
  if (!mindMapId) {
    return;
  }

  const main = renderAppShell({
    title: "マインドマップ編集",
    rightActionHtml: '<a class="app-shell__link" href="/mind-maps">一覧へ戻る</a>',
  });

  const editor = document.createElement("div");
  editor.id = "mind-editor";
  editor.className = "mind-editor";
  main.appendChild(editor);

  const mind = new MindElixir({
    el: "#mind-editor",
    direction: MindElixir.LEFT,
    draggable: true,
    contextMenu: true,
    toolBar: true,
    nodeMenu: true,
    keypress: true,
  });

  const data = await loadMindMap(mindMapId);
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  if (!Array.isArray(data.nodes)) {
    console.error("不正なAPIレスポンスです。nodes が配列ではありません", data);
  }

  mind.init(buildMindElixirData(nodes));
  setupOperationListener(mind, mindMapId);
}

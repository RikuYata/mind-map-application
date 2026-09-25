import MindElixir from "mind-elixir";
import "mind-elixir/style.css";
import { requireSession } from "../auth_guard";
import { csrfHeaders } from "../csrf";
import { createNodeIdResolver, resolveAddChildSortOrder, resolveParentNodeId } from "../node_id_sync";
import { showErrorToast, showSuccessToast } from "../toast";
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

type AddNodeResponse = {
  id: string;
  mindmap_id: string;
  text: string;
  parent_id: string | null;
  sort_order: number;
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
): Promise<AddNodeResponse> {
  const payload = {
    parent_id: parentId,
    text,
    sort_order: sortOrder ?? 0,
  };

  console.debug("AddNode request", { mindMapId, payload });

  // 作成直後にリロード/離脱されてもリクエストが破棄されないようkeepaliveを付与
  const response = await fetch(`/api/mind-maps/${mindMapId}/nodes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify(payload),
    keepalive: true,
  });

  const responseText = await response.text();
  console.debug("AddNode response", { status: response.status, body: responseText });

  if (!response.ok) {
    throw new Error(`ノード追加に失敗: ${response.status}`);
  }

  return JSON.parse(responseText) as AddNodeResponse;
}

async function RemoveNode(
  mindMapId: string,
  nodeId: string
): Promise<void> {
  const response = await fetch(`/api/mind-maps/${mindMapId}/nodes/${nodeId}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders(),
    },
  });

  if (!response.ok) {
    throw new Error(`ノード削除に失敗: ${response.status}`);
  }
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
      ...csrfHeaders(),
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

function findParentNode(node: { id?: string | number; parent?: unknown } | undefined, rootNode: unknown): { id?: string | number; children?: unknown[] } | undefined {
  if (!node || !rootNode || typeof rootNode !== "object") {
    return undefined;
  }

  const visit = (current: unknown, parentCandidate?: { id?: string | number; children?: unknown[] }): { id?: string | number; children?: unknown[] } | undefined => {
    if (!current || typeof current !== "object") {
      return undefined;
    }

    const currentNode = current as { id?: string | number; parent?: unknown; children?: unknown[] };
    if (currentNode.id && node.id && String(currentNode.id) === String(node.id)) {
      return parentCandidate;
    }

    if (Array.isArray(currentNode.children)) {
      for (const child of currentNode.children) {
        const found = visit(child, currentNode);
        if (found) {
          return found;
        }
      }
    }

    return undefined;
  };

  return visit(rootNode);
}

function preventImeEnterFromFinishingEdit(event: KeyboardEvent) {
  if (event.key === "Enter" && (event.isComposing || event.keyCode === 229)) {
    event.stopPropagation();
  }
}

function setupOperationListener(mind: MindElixir, mindMapId: string) {
  const nodeIdResolver = createNodeIdResolver();

  mind.bus.addListener("operation", async (operation) => {
    if (operation.name === "addChild" || operation.name === "insertSibling") {
      const localId = String(operation.obj.id);
      // 親ID解決やfetch開始前にeditTopicが同期的に走り、その間に確定編集が発火しうるため、
      // pending登録だけは他の処理より先に同期で行っておく
      let resolveAddNodeId!: (id: string) => void;
      let rejectAddNodeId!: (error: unknown) => void;
      const addNodePromise = new Promise<string>((resolve, reject) => {
        resolveAddNodeId = resolve;
        rejectAddNodeId = reject;
      });
      addNodePromise.catch(() => { /* 未消費rejectionの警告防止。実際のハンドリングは下のcatch節で行う */ });
      nodeIdResolver.trackPendingNodeId(operation.obj, addNodePromise);

      const parentNode = operation.obj.parent as { id?: string | number; children?: unknown[] } | undefined;
      const parentIdCandidate = parentNode?.id ?? (typeof operation.obj.parent === "string" ? operation.obj.parent : undefined) ?? (operation.obj.parent && typeof operation.obj.parent === "object" ? (operation.obj.parent as { id?: string | number }).id : undefined);
      let parentId = await resolveParentNodeId(parentNode ?? parentIdCandidate, nodeIdResolver);
      const text = operation.obj.topic;
      const sortOrder = resolveAddChildSortOrder(
        parentNode?.children ?? [],
        operation.obj,
      );

      if (!parentId && operation.obj && typeof operation.obj === "object") {
        const rootNode = (mind as unknown as { nodeData?: unknown }).nodeData;
        const resolvedParentNode = findParentNode(operation.obj as { id?: string | number; parent?: unknown }, rootNode);
        if (resolvedParentNode?.id) {
          parentId = String(resolvedParentNode.id);
        }
      }

      if (!parentId && parentNode) {
        const fallbackParentId = String(parentNode.id ?? "");
        if (fallbackParentId) {
          parentId = fallbackParentId;
        }
      }

      if (!parentId && operation.obj.parent && typeof operation.obj.parent === "object") {
        const fallbackParentId = String((operation.obj.parent as { id?: string | number }).id ?? "");
        if (fallbackParentId) {
          parentId = fallbackParentId;
        }
      }

      if (!parentId) {
        rejectAddNodeId(new Error("親ノードのID取得に失敗しました"));
        nodeIdResolver.clearPendingNodeId(operation.obj);
        mind.undo();
        showErrorToast("親ノードのID取得に失敗しました。もう一度お試しください。");
        return;
      }

      // サーバー側でノードIDを採番する。フロントとサーバーの処理を不可分にするため。
      const localNodeId = String(operation.obj.id ?? "");

      try {
        const node = await AddNode(mindMapId, parentId, text, sortOrder);
        const serverNodeId = node.id;
        resolveAddNodeId(serverNodeId);
        if (localNodeId) {
          nodeIdResolver.trackResolvedNodeId(localNodeId, serverNodeId);
        }
        nodeIdResolver.trackResolvedNodeId(operation.obj, serverNodeId);
        operation.obj.id = serverNodeId;
      }
      catch (error) {
        rejectAddNodeId(error);
        mind.undo();
        showErrorToast("ノードの追加に失敗しました。もう一度お試しください。");
      } finally {
        nodeIdResolver.clearPendingNodeId(operation.obj);
      }

    }

    if (operation.name === "removeNodes") {
      // 複数ノード選択削除は無効化: UIを元に戻してAPIは呼ばない
      if (operation.objs.length > 1) {
        mind.undo();
        return;
      }
      const rawNodeId = operation.objs[0]?.id ? String(operation.objs[0].id) : undefined;
      const nodeId = (await nodeIdResolver.resolveServerNodeId(operation.objs[0])) ?? rawNodeId;
      if (!nodeId) {
        mind.undo();
        showErrorToast("ノードIDの取得に失敗しました。もう一度お試しください。");
        return;
      }
      //PEND リリースでは await 不要。MindElixir が UI を先に更新済みで再描画も予定がないため、fire-and-forget の方が速い
      try {
        await RemoveNode(mindMapId, nodeId);
        showSuccessToast("ノードを削除しました。");
      }
      catch (error) {
        mind.undo();
        showErrorToast("ノードの削除に失敗しました。もう一度お試しください。");
      }
    }

    if (operation.name === "finishEdit") {
      // テキストの編集が完了した
      // 具体的な動作: テキスト編集後 Enter, Tab, カーソルを外に移す 
      // 追加直後の確定編集はサーバーID解決前に発火しうるため、解決を待つ
      const rawNodeId = operation.obj.id ? String(operation.obj.id) : undefined;
      const nodeId = (await nodeIdResolver.resolveServerNodeId(operation.obj)) ?? rawNodeId;
      if (!nodeId) {
        showErrorToast("ノードIDの取得に失敗しました。もう一度お試しください。");
        return;
      }
      const editText = operation.obj.topic;

      try {
        await EditNodeText(mindMapId, nodeId, editText);
      }
      catch (error) {
        showErrorToast("ノードの編集に失敗しました。もう一度お試しください。");
      }
    }
  });
}

export async function init() {
  if (!(await requireSession())) {
    return;
  }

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
  editor.addEventListener("keydown", preventImeEnterFromFinishingEdit, true);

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

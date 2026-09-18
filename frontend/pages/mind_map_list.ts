import deleteDangerIconUrl from "../assets/icon-delete-danger.svg";
import renameIconUrl from "../assets/icon-rename.svg";
import { requireSession } from "../auth_guard";
import { csrfHeaders } from "../csrf";
import { showErrorToast, showSuccessToast } from "../toast";
import { renderAppShell } from "./app_shell";

type MindMapListItem = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

type Node = {
  mindMapsId: string;
  nodeId: string;
  text: string;
  sortOrder: number;
};

type MindMap = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  nodes: Node[];
};

type PageElements = {
  listEl: HTMLUListElement;
  emptyEl: HTMLParagraphElement;
  formEl: HTMLFormElement;
  inputEl: HTMLInputElement;
  buttonEl: HTMLElement;
  searchInputEl: HTMLInputElement;
  clearButtonEl: HTMLButtonElement;
};

export async function init() {
  if (!(await requireSession())) {
    return;
  }

  renderShell();

  const { listEl, emptyEl, inputEl, buttonEl, searchInputEl, clearButtonEl } = getRequiredElements();
  const mindMapState = {
    items: sortMindMapsByName(await fetchMindMapList()),
  };

  bindCreateMindMapHandler(inputEl, buttonEl);
  bindSearchHandler(listEl, emptyEl, searchInputEl, clearButtonEl, mindMapState);
}

function getRequiredElements(): PageElements {
  const listEl = document.getElementById("mindmap-list") as HTMLUListElement | null;
  const emptyEl = document.getElementById("empty-message") as HTMLParagraphElement | null;
  const formEl = document.getElementById("create-form") as HTMLFormElement | null;
  const inputEl = document.getElementById("new-name") as HTMLInputElement | null;
  const buttonEl = document.getElementById("mm-create-button");
  const searchInputEl = document.getElementById("list-search") as HTMLInputElement | null;
  const clearButtonEl = document.getElementById("list-search-clear") as HTMLButtonElement | null;

  if (!listEl || !emptyEl || !formEl || !inputEl || !buttonEl || !searchInputEl || !clearButtonEl) {
    throw new Error("一覧画面の要素取得に失敗");
  }

  return {
    listEl,
    emptyEl,
    formEl,
    inputEl,
    buttonEl,
    searchInputEl,
    clearButtonEl,
  };
}

function sortMindMapsByName(mindMaps: MindMapListItem[]): MindMapListItem[] {
  return [...mindMaps].sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

function filterMindMaps(mindMaps: MindMapListItem[], query: string): MindMapListItem[] {
  const keyword = query.trim().toLocaleLowerCase();
  if (!keyword) {
    return mindMaps;
  }

  return mindMaps.filter((mindMap) => mindMap.name.toLocaleLowerCase().includes(keyword));
}

function bindSearchHandler(
  listEl: HTMLUListElement,
  emptyEl: HTMLParagraphElement,
  searchInputEl: HTMLInputElement,
  clearButtonEl: HTMLButtonElement,
  mindMapState: { items: MindMapListItem[] },
): void {
  const renderFilteredList = () => {
    const query = searchInputEl.value;
    const filteredMindMaps = filterMindMaps(mindMapState.items, query);
    const hasQuery = query.trim().length > 0;

    clearButtonEl.hidden = !hasQuery;
    emptyEl.textContent = hasQuery
      ? "該当するマインドマップはありません"
      : "マインドマップがありません";

    renderMindMapList(listEl, emptyEl, filteredMindMaps, async (mindMapId) => {
      await deleteMindMap(mindMapId);
      mindMapState.items = mindMapState.items.filter((mindMap) => mindMap.id !== mindMapId);
      renderFilteredList();
    }, async (mindMapId, name) => {
      await renameMindMap(mindMapId, name);
      mindMapState.items = sortMindMapsByName(
        mindMapState.items.map((mindMap) => {
          if (mindMap.id !== mindMapId) {
            return mindMap;
          }

          return {
            ...mindMap,
            name,
          };
        }),
      );
      renderFilteredList();
    });
  };

  searchInputEl.addEventListener("input", renderFilteredList);
  clearButtonEl.addEventListener("click", () => {
    searchInputEl.value = "";
    searchInputEl.focus();
    renderFilteredList();
  });

  renderFilteredList();
}

async function fetchMindMapList(): Promise<MindMapListItem[]> {
  //   GET /api/mind-maps を呼ぶ
  const listResponse = await fetch(`/api/mind-maps`);
  if (!listResponse.ok) {
    throw new Error(`マインドマップ一覧の取得に失敗:${listResponse.status}`);
  }

  return await listResponse.json();
}

function bindCreateMindMapHandler(inputEl: HTMLInputElement, buttonEl: HTMLElement): void {
  // 新規作成ボタン
  buttonEl.addEventListener("click", async (e) => {
    e.preventDefault();
    const name = inputEl.value.trim();
    if (!name) {
      return;
    }

    try {
      const mindMap = await createMindMap(name);

      // 作成成功後に /mind-maps/:id へ遷移
      // location.hrefはブラウザが今開いているURLを示すプロパティ
      location.href = `/mind-maps/${mindMap.id}`;
    }
    catch (error) {
      showErrorToast("マインドマップの作成に失敗しました。もう一度お試しください。");
    }
  });
}

function renderMindMapList(
  listEl: HTMLUListElement,
  emptyEl: HTMLParagraphElement,
  mindMaps: MindMapListItem[],
  onDelete: (mindMapId: string) => Promise<void>,
  onRename: (mindMapId: string, name: string) => Promise<void>,
): void {
  listEl.innerHTML = "";

  if (mindMaps.length === 0) {
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;

  for (const mindMap of mindMaps) {
    const li = document.createElement("li");
    li.className = "mm-list-item";

    const card = document.createElement("div");
    card.className = "mm-list-card";
    card.innerHTML = `
      <button type="button" class="mm-list-card__main">
        <span class="mm-list-card__title">${escapeHtml(mindMap.name)}</span>
        <span class="mm-list-card__meta">更新: ${formatDateTime(mindMap.updatedAt)}</span>
        <span class="mm-list-card__meta">作成: ${formatDateTime(mindMap.createdAt)}</span>
      </button>
      <div class="mm-list-card__actions" aria-label="マインドマップ操作">
        <button type="button" class="mm-list-card__action" aria-label="マインドマップ名を変更">
          <span class="mm-list-card__action-icon" aria-hidden="true">
            <img src="${renameIconUrl}" alt="" />
          </span>
        </button>
        <button type="button" class="mm-list-card__action mm-list-card__action--danger" aria-label="マインドマップを削除">
          <span class="mm-list-card__action-icon" aria-hidden="true">
            <img src="${deleteDangerIconUrl}" alt="" />
          </span>
        </button>
      </div>
    `;

    const mainButton = card.querySelector(".mm-list-card__main") as HTMLButtonElement | null;
    if (!mainButton) {
      throw new Error("一覧カードの描画に失敗");
    }

    mainButton.addEventListener("click", () => {
      location.href = `/mind-maps/${mindMap.id}`;
    });

    // 削除ボタンのイベント
    const deleteButton = card.querySelector(".mm-list-card__action--danger") as HTMLButtonElement | null;
    if (!deleteButton) {
      throw new Error("削除ボタンの取得に失敗");
    }
    deleteButton.addEventListener("click", async () => {
      await onDelete(mindMap.id);
    });

    // 名前編集ボタンのイベント
    const renameButton = card.querySelector(
      '.mm-list-card__action[aria-label="マインドマップ名を変更"]',
    ) as HTMLButtonElement | null;

    if (!renameButton) {
      throw new Error("リネームボタンの取得に失敗");
    }

    renameButton.addEventListener("click", () => {
      const renamed = window.prompt("新しいマインドマップ名を入力してください", mindMap.name);
      if (renamed === null) {
        return;
      }

      const name = renamed.trim();
      if (!name || name === mindMap.name) {
        return;
      }

      void onRename(mindMap.id, name);
    });

    li.appendChild(card);
    listEl.appendChild(li);
  }
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function createMindMap(name: string): Promise<MindMap> {
  const response = await fetch("/api/mind-maps", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({
      name,
    }),
  });

  if (!response.ok) {
    throw new Error(`マインドマップの作成に失敗: ${response.status}`);
  }

  return await response.json();
}

async function deleteMindMap(mindMapsId: string): Promise<void> {
  const response = await fetch(`/api/mind-maps/${mindMapsId}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders(),
    },
  });

  if (!response.ok) {
    throw new Error(`マインドマップの作成に失敗: ${response.status}`);
  }
}

async function renameMindMap(mindMapsId: string, name: string): Promise<void> {
  const response = await fetch(`/api/mind-maps/${mindMapsId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({
      name,
    }),
  });

  if (!response.ok) {
    throw new Error(`マインドマップ名の変更に失敗: ${response.status}`);
  }
}

function renderShell(): HTMLElement {
  const main = renderAppShell({
    title: "マインドマップ一覧",
    description: "新規作成または既存マップを選択してください",
  });

  const section = document.createElement("section");
  section.className = "mm-list-section";
  section.innerHTML = `
    <form id="create-form" class="mm-create-form">
      <input id="new-name" type="text" placeholder="新しいマインドマップ名" />
      <button id="mm-create-button" type="submit">新規作成</button>
    </form>
        <div class="mm-search-row">
      <input id="list-search" type="search" placeholder="マインドマップを検索" aria-label="マインドマップ検索" />
      <button id="list-search-clear" class="mm-clear-button" type="button" hidden>クリア</button>
    </div>
    <p id="empty-message" class="mm-empty" hidden>マインドマップがありません</p>
    <ul id="mindmap-list" class="mm-list"></ul>
  `;

  main.appendChild(section);
  return main;
}

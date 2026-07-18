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
  renderShell();

  const { listEl, emptyEl, inputEl, buttonEl, searchInputEl, clearButtonEl } = getRequiredElements();
  const mindMaps = await fetchMindMapList();
  const sortedMindMaps = sortMindMapsByName(mindMaps);

  bindCreateMindMapHandler(inputEl, buttonEl);
  bindSearchHandler(listEl, emptyEl, searchInputEl, clearButtonEl, sortedMindMaps);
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
  mindMaps: MindMapListItem[],
): void {
  const renderFilteredList = () => {
    const query = searchInputEl.value;
    const filteredMindMaps = filterMindMaps(mindMaps, query);
    const hasQuery = query.trim().length > 0;

    clearButtonEl.hidden = !hasQuery;
    emptyEl.textContent = hasQuery
      ? "該当するマインドマップはありません"
      : "マインドマップがありません";

    renderMindMapList(listEl, emptyEl, filteredMindMaps);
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
      console.log("マインドマップ名を入力してください");
      return;
    }

    const mindMap = await createMindMap(name);
    console.log(mindMap);

    // 作成成功後に /mind-maps/:id へ遷移
    // location.hrefはブラウザが今開いているURLを示すプロパティ
    location.href = `/mind-maps/${mindMap.id}`;
  });
}

function renderMindMapList(
  listEl: HTMLUListElement,
  emptyEl: HTMLParagraphElement,
  mindMaps: MindMapListItem[],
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
          <span class="mm-list-card__action-icon" aria-hidden="true">${getRenameIconSvg()}</span>
        </button>
        <button type="button" class="mm-list-card__action mm-list-card__action--danger" aria-label="マインドマップを削除">
          <span class="mm-list-card__action-icon" aria-hidden="true">${getDeleteIconSvg()}</span>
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

    li.appendChild(card);
    listEl.appendChild(li);
  }
}

function getRenameIconSvg(): string {
  return `
    <svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3.75 6.25H8.75" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M3.75 10H13.75" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M3.75 13.75H10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M13.958 4.792L15.208 3.542C15.898 2.851 17.018 2.851 17.708 3.542C18.399 4.232 18.399 5.351 17.708 6.042L16.458 7.292M13.958 4.792L8.958 9.792C8.719 10.031 8.556 10.336 8.492 10.667L8.125 12.5L9.958 12.133C10.289 12.067 10.594 11.906 10.833 11.667L15.833 6.667M13.958 4.792L15.833 6.667" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function getDeleteIconSvg(): string {
  return `
    <svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4.167 5.833H15.833" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M7.5 5.833V4.583C7.5 3.893 8.06 3.333 8.75 3.333H11.25C11.94 3.333 12.5 3.893 12.5 4.583V5.833" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6.667 8.333V14.167C6.667 15.087 7.413 15.833 8.333 15.833H11.667C12.587 15.833 13.333 15.087 13.333 14.167V8.333" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M8.75 8.75V13.333" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M11.25 8.75V13.333" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
  `;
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

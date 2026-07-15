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
}

export async function init() {

  //   GET /api/mind-maps を呼ぶ
  const listResponse = await fetch(`/api/mind-maps`);
  if (!listResponse.ok) {
    throw new Error(`マインドマップ一覧の取得に失敗:${listResponse.status}`);
  }



  const mindMaps: MindMapListItem[] = await listResponse.json();
  console.log(mindMaps);

  // 一覧 DOM を生成して表示
  const mountPoint = document.getElementById("map");
  if (!mountPoint) {
    throw new Error("一覧の描画先 #map が見つかりません");
  }

  // 新規作成ボタン
  const input = document.createElement("input");
  input.type = "text";
  input.id = "new-form";
  const button = document.createElement("button");
  button.textContent = "＋";
  button.addEventListener('click', async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) {
      console.log("マインドマップ名を入力してください");
      return;
    }

    const mindMap: MindMap = await createMindMap(name);
    console.log(mindMap);

    // 作成成功後に /mind-maps/:id へ遷移
    // location.hrefはブラウザが今開いているURLを示すプロパティ
    location.href = `/mind-maps/${mindMap.id}`;


  })
  mountPoint.appendChild(button);
  mountPoint.appendChild(input);


  const ul = document.createElement("ul");
  for (const mindMap of mindMaps) {
    const li = document.createElement("li");
    li.textContent = mindMap.name;
    li.style.cursor = "pointer"; // カーソルをポインターに
    li.addEventListener("click", () => {
      location.href = `/mind-maps/${mindMap.id}`;
    });
    ul.appendChild(li);
  }

  mountPoint.append(ul);

}

async function createMindMap(name: string): Promise<MindMap> {
  const response = await fetch("/api/mind-maps", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      {
        name: name
      }
    )
  });

  if (!response.ok) {
    throw new Error(`マインドマップの作成に失敗: ${response.status}`);
  }

  return await response.json();
}

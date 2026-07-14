type MindMapListItem = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export async function init() {
  // TODO: 一覧ページのロジックを実装する

  //   GET /api/mind-maps を呼ぶ
  const response = await fetch(`/api/mind-maps`);
  if (!response.ok) {
    throw new Error(`マインドマップ一覧の取得に失敗:${response.status}`);
  }



  const mindMaps: MindMapListItem[] = await response.json();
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
    // const form = document.getElementById("new-form");
    if (!input.value) {
      console.log("マインドマップ名を入力してください");
    }
    else {
      const response = await CreateMindmap(input.value);
    }
  })
  mountPoint.appendChild(button);
  mountPoint.appendChild(input);


  const ul = document.createElement("ul");
  for (const mindMap of mindMaps) {
    const li = document.createElement("li");
    li.textContent = mindMap.name;
    ul.appendChild(li);
  }

  mountPoint.append(ul);

  // 新規作成ボタンで POST /api/mind-maps 実行
  // 作成成功後に /mind-maps/:id へ遷移
}

async function CreateMindmap(name: string) {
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

  return response.json();
}

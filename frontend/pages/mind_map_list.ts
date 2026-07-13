export async function init() {
  // TODO: 一覧ページのロジックを実装する

  //   GET /api/mind-maps を呼ぶ
  const response = await fetch(`/api/mind-maps`);
  if (!response.ok) {
    throw new Error(`マインドマップ一覧の取得に失敗:${response.status}`);
  }

  type MindMapListItem = {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
  };

  const mindMaps: MindMapListItem[] = await response.json();
  console.log(mindMaps);

  // 一覧 DOM を生成して表示
  const mountPoint = document.getElementById("map");
  if (!mountPoint) {
    throw new Error("一覧の描画先 #map が見つかりません");
  }

  const ul = document.createElement("ul");
  for (const mindMap of mindMaps) {
    const li = document.createElement("li");
    li.textContent = mindMap.name;
    ul.appendChild(li);
  }

  mountPoint.replaceChildren(ul);

  // 新規作成ボタンで POST /api/mind-maps 実行
  // 作成成功後に /mind-maps/:id へ遷移
}

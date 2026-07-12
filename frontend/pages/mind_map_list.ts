export async function init() {
  // TODO: 一覧ページのロジックを実装する

  //   GET /api/mind-maps を呼ぶ
  const response = await fetch(`/api/mind-maps`);
  if (!response.ok) {
    throw new Error(`マインドマップ一覧の取得に失敗:${response.status}`);
  }
  // 一覧 DOM を生成して表示
  // 新規作成ボタンで POST /api/mind-maps 実行
  // 作成成功後に /mind-maps/:id へ遷移
}

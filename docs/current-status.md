# Current Status

Last updated: 2026-08-08

## 1. Build Status
- Backend build: success (`npm run build`)
- Frontend build: success (`npm run build:client`)

## 2. Implemented (MVP Core)
- ページルーティング
  - `/` -> `/mind-maps` へ 303 リダイレクト
  - `/mind-maps` と `/mind-maps/:mindMapsId` をSPAとして配信
- マインドマップ
  - 一覧取得: `GET /api/mind-maps`
  - 1件取得: `GET /api/mind-maps/:mindMapsId`
  - 新規作成: `POST /api/mind-maps`
  - 削除: `DELETE /api/mind-maps/:mindMapsId`
  - 名前変更: `PATCH /api/mind-maps/:mindMapsId`
- ノード
  - 追加: `POST /api/mind-maps/:mindMapsId/nodes`
  - テキスト編集: `PATCH /api/mind-maps/:mindMapsId/nodes/:nodesId`
  - 削除: `DELETE /api/mind-maps/:mindMapsId/nodes/:nodesId`
- フロント挙動
  - MindElixir operation イベントで追加/編集/削除をAPI同期
  - 複数ノード選択削除は `mind.undo()` により無効化

## 3. Design Decisions Added in This Session
- ノードID採番方針と複数削除ポリシー
  - `docs/adr/0001-node-id-and-delete-policy.md`
- バリデーション失敗時のステータス方針
  - `docs/adr/0002-node-endpoint-validation-and-status-code.md`
- sort_order の許容範囲と再採番方針
  - `docs/adr/0003-sort-order-range-and-resequencing-policy.md`
- ノードID同期と DELETE 204 応答の扱い
  - `docs/adr/0004-node-id-sync-race-and-delete-204-handling.md`
- 認証方式（セッションベース採用、OAuth2/OIDC は将来拡張）
  - `docs/adr/0005-authentication-architecture.md`

## 4. Known Gaps / Risks
- ADR 0005 は Proposed であり、認証・認可（users/sessions テーブル、`mind_maps.owner_id`、ログイン/ログアウト実装）は未着手。
- `PATCH /api/mind-maps/:mindMapsId/nodes/:nodesId` は router 側の `catch` で 500 を返す。DB層でも例外は再送出されるため、予期せぬDB例外が 404 に誤変換されるリスクは低減済み。
- DB接続関数 `ConnectToDatabase` が `mindmap_router.ts` と `node_router.ts` に重複。
- ルーターでのバリデーション粒度は最小限で、文字数制約・正規化ルールは未定義。

## 5. Tried But Failed (For Restart Context)
- クライアントIDをそのまま永続化する方針は、後続の親子参照で不整合を招きやすかった。
- `parent_id` 先行厳密チェックは、ID真正値の同期前だと誤検知が発生しやすかった。

## 6. Restart Checklist
1. `npm install`
2. `npm run build`
3. `npm run build:client`
4. `npm run dev:all`（または backend/frontend を個別起動）
5. 動作確認:
   - 一覧表示 -> 新規作成 -> 編集画面遷移
   - 子ノード追加/編集/削除
   - 複数選択で削除操作してもロールバックされること

# Current Status

Last updated: 2026-08-10

## 1. Documentation Status
- ADR 0005 の認証設計を反映し、関連ドキュメントを更新済み。
- 認証・認可の実装はまだ未着手であり、今後の実装タスクとして整理中。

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
- 認証・認可の実装は未着手。`users` / `sessions` / `mind_maps.owner_id` / 認証ミドルウェアの追加が必要。
- パスワードリセット、CSRF、アカウントロックアウト、セッションローテーションは設計済みだが未実装。
- 既存の mind map / node API には所有者チェックがまだ追加されていない。

## 5. Restart Checklist
1. 認証用テーブルと初期スキーマを追加する。
2. 登録 / ログイン / ログアウト / パスワードリセット API を実装する。
3. 認証ミドルウェアと所有者ベース認可を追加する。
4. 401 / 403 / 404 のレスポンス方針を API 全体へ適用する。

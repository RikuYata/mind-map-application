# TODO

Last updated: 2026-07-25

## High Priority
- [x] OpenAPI と実装の整合
  - `POST /api/mind-maps/:mindMapsId/nodes` の `id` 責務を統一する。
  - 実装に合わせる場合: OpenAPIから `id` 必須を外し、レスポンスに採番後 `id` を明記する。
  - 逆にOpenAPIに合わせる場合: サーバー側採番をやめてクライアントIDを受理する実装へ戻す。
- [x] ノード追加時のDBスキーマ整合を確認
  - `nodes.id` がサーバー採番方針で必ず生成されることを保証する。
  - 必要に応じて `db/init` にマイグレーション追加。
- [x] `PATCH /api/mind-maps/:mindMapsId/nodes/:nodesId` の例外ハンドリング修正
  - `catch` 空実装を解消し、500または適切なエラーレスポンスを返す。

## Medium Priority
- [x] DB接続処理の共通化
  - `ConnectToDatabase` の重複を解消して共通モジュール化。
- [x] バリデーション強化
  - `text` は空文字も許容する。
  - [x] `sort_order` の許容範囲や再採番方針を定義する。（ADR 0003）
- [x] APIエラーのフロント通知改善
  - `alert` 依存を減らし、画面内通知へ変更。

## Low Priority
- [ ] テスト方針の具体化
  - 最低限のAPI統合テスト（作成/追加/編集/削除）を追加。
  - UI手動確認手順を自動テストへ段階移行。
- [ ] コメント整理
  - 既に方針決定済みの `PEND` コメントを整理し、古い前提を削除。

## Verification Notes
- 再開時は `docs/current-status.md` の Restart Checklist から実施する。
- 設計判断は `docs/adr/` の最新ADRを優先して参照する。

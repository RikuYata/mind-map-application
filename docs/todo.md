# TODO

Last updated: 2026-08-10

## High Priority
- [ ] 認証基盤の実装（ADR 0005）
  - `users` / `sessions` / `access_tokens` / `refresh_tokens` を追加する。
  - パスワードハッシュ（bcrypt または argon2）で保存する。
  - `POST /api/auth/register` / `POST /api/auth/login` / `POST /api/auth/logout` を実装する。
  - セッション Cookie に `Secure` / `HttpOnly` / `SameSite` を設定する。
  - ログイン時のセッション ID 再生成とログアウト時のセッション失効を実装する。
- [ ] 所有者ベース認可の実装（ADR 0005）
  - `mind_maps.owner_id` を追加する。
  - 全 mind map / node 操作で所有者チェックを適用する。
  - 未認証 401、非所有者 403、未存在 404 のレスポンスを統一する。
- [ ] パスワードリセットとアカウント保護の実装
  - メール送信基盤を選定し、ローカル開発では Mailpit などを使えるようにする。
  - リセットトークンの有効期限・再発行・失敗回数制御を実装する。
  - ログイン試行制限・指数バックオフ・アカウントロックアウトを実装する。
- [ ] セキュリティ対策の実装
  - CSRF トークンと Origin / Referer 検証を実装する。
  - セッションローテーションと同時セッション数上限（5 セッション）を実装する。
  - パスワード変更・権限変更時の全端末即時失効を実装する。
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

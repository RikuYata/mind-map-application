# ADR Index

このディレクトリには設計決定記録（ADR）を保存する。

## Records
- 0001: ノードID採番方針と複数ノード削除ポリシー
  - `0001-node-id-and-delete-policy.md`
- 0002: ノードAPIの入力バリデーションとHTTPステータス
  - `0002-node-endpoint-validation-and-status-code.md`
- 0003: sort_order の許容範囲と再採番方針
  - `0003-sort-order-range-and-resequencing-policy.md`
- 0004: ノードID同期と DELETE 204 応答の扱い
  - `0004-node-id-sync-race-and-delete-204-handling.md`
- 0005: 認証方式はセッションベースを採用し、OAuth2/OIDC は将来拡張とする
  - `0005-authentication-architecture.md`
- 0006: 認証実装の未対応項目と完了チェックリストを明文化する
  - `0006-authentication-implementation-checklist.md`
- 0007: 失効済み認証データは保持後に定期削除する
  - `0007-authentication-data-retention.md`
- 0008: 認証APIの例外処理とHTTPステータス設計
  - `0008-authentication-error-handling.md`
- 0009: 認証実装の現行状態と要件差分を明文化する
  - `0009-authentication-current-state.md`
- 0010: パスワードリセットのメール配信方式を選定する
  - `0010-password-reset-email-delivery.md`
- 0011: フロントエンドのログイン画面遷移方式を定める
  - `0011-frontend-login-navigation.md`
- 0012: AWSリソース操作はIAM Identity Center、EC2実行権限は専用ロールに分離する
  - `0012-aws-identity-and-ec2-role.md`
- 0013: システム全体のアーキテクチャ概要を定める
  - `0013-system-architecture-overview.md`

## Rule
- 仕様・実装方針を変更したら、新しい番号でADRを追加する。
- 既存ADRは上書きせず、Superseded状態で後続ADRから参照する。

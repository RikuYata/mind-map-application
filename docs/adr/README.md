# ADR Index

このディレクトリには設計決定記録（ADR）を保存する。

## Records
- 0001: ノードID採番方針と複数ノード削除ポリシー
  - `0001-node-id-and-delete-policy.md`
- 0002: ノードAPIの入力バリデーションとHTTPステータス
  - `0002-node-endpoint-validation-and-status-code.md`

## Rule
- 仕様・実装方針を変更したら、新しい番号でADRを追加する。
- 既存ADRは上書きせず、Superseded状態で後続ADRから参照する。

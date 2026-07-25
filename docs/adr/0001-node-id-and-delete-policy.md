# ADR 0001: ノードID採番方針と複数ノード削除ポリシー

- Status: Accepted
- Date: 2026-07-25

## Context
- 編集画面は MindElixir の operation イベントでノード追加・削除・編集を同期している。
- ルートノードはマインドマップ作成時にサーバー側で自動作成されるため、編集画面で新規ルート追加は前提にしない。
- ノード削除は単一ノード削除を対象とし、複数ノード選択削除は今回のMVP対象外。

## Decision
1. ノードIDはサーバー側で採番する。
2. フロントは `addChild` 後に API レスポンスの `id` を `operation.obj.id` に反映して、以後の操作IDを正規化する。
3. 複数ノード選択削除は無効化する。
   - `removeNodes` で対象が2件以上なら `mind.undo()` で即時ロールバックし、APIは呼ばない。
   - 単一ノードのみ削除APIを呼ぶ。
4. 子ノード削除はDBの外部キー制約に委譲する。
   - `nodes.parent_id -> nodes.id ON DELETE CASCADE`

## Consequences
- クライアントとサーバーでノードIDの真正値が一致し、後続の編集/削除でID不整合が起きにくくなる。
- MVP外の複数選択削除をUIで防止できる。
- 親ノード削除時の子孫削除はDBが担保するため、アプリ側ロジックを簡素化できる。

## Tried But Failed
- 失敗案1: クライアントで生成したIDをそのまま信頼して永続化。
  - 後続の親子参照でID不整合を起こしやすく、運用上の一貫性が悪化した。
- 失敗案2: `parent_id` の存在チェックを先に厳密適用。
  - ノードIDの真正値同期前だと、クライアント側参照IDとDB側IDの不整合で誤検知しやすかった。

## References
- frontend/pages/mind_map_edit.ts
- src/dataaccess/node_gateway.ts
- db/init/01_schema.sql

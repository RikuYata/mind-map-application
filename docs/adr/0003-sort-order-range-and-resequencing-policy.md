# ADR 0003: sort_order の許容範囲と再採番方針

- Status: Accepted
- Date: 2026-07-25

## Context
- `sort_order` は兄弟ノード間の描画順を表すが、従来は整数であることしか検証していなかった。
- 追加・削除時の再採番方針が未定義だと、重複や欠番が生じて並び順の挙動が不安定になる。
- フロントエンドは `sort_order` を使って兄弟ノードを昇順に描画しており、順序の一貫性が必要である。

## Decision
1. `sort_order` は非負整数とする。
   - 許容範囲: `0 <= sort_order <= 2147483647`
2. 兄弟ノード集合（同一 `mindmap_id` かつ同一 `parent_id`）では `sort_order` を 0 始まり連番で維持する。
3. 追加時の方針:
   - 受け取った `sort_order` が兄弟数より大きい場合は末尾（兄弟数）へ丸める。
   - 挿入位置以上の兄弟ノードを `+1` してから新規ノードを挿入する。
4. 削除時の方針:
   - 削除対象より後ろの兄弟ノードを `-1` して詰める。
5. 追加・削除・再採番は同一トランザクション内で実行する。

## Consequences
- 兄弟ノード内で `sort_order` の重複と欠番が起きにくくなる。
- フロントエンド側の並び順が安定し、再読み込み後の順序ズレを抑制できる。
- 追加・削除ごとに更新対象行が増えるため、兄弟数が極端に多い場合は更新コストが増える。

## References
- docs/openapi.yaml
- src/presentation/node_router.ts
- src/dataaccess/node_gateway.ts
- frontend/pages/mind_map_edit.ts

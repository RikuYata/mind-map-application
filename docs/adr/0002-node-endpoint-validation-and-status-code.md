# ADR 0002: ノードAPIの入力バリデーションとHTTPステータス

- Status: Accepted
- Date: 2026-07-25

## Context
- ノードAPIは `req.body` の値をそのままDB層へ渡しやすく、型不正の検知が遅れる。
- これまでは入力不正とリソース未存在の区別が曖昧になりやすかった。

## Decision
1. 入力不正は `400 Bad Request` を返す。
2. 対象マインドマップ/ノードが存在しない場合は `404 Not Found` を返す。
3. ノードAPIで最低限の型検証をルーターで実施する。
   - `POST /api/mind-maps/:mindMapsId/nodes`
     - `parent_id`: non-empty string
     - `text`: string
     - `sort_order`: integer
   - `PATCH /api/mind-maps/:mindMapsId/nodes/:nodesId`
     - `text`: string

## Consequences
- クライアント起因の入力不正と、データ未存在を明確に分離できる。
- API利用側がエラー原因を判別しやすくなる。

## Open Issues
- なし（ID採番責務は ADR 0001 に従いサーバー側採番で確定）。

## References
- src/presentation/node_router.ts
- docs/openapi.yaml

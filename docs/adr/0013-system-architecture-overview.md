# ADR 0013: システム全体のアーキテクチャ概要を定める

- Status: Accepted
- Date: 2026-10-17

## Context
- 設計判断が ADR 0001〜0012 に個別に分散しており、システム全体の構成と責務分割を一箇所で確認できない。
- README の「設計」に記載している構成（アーキテクチャ・認証認可・データモデル）を、判断の根拠付きで記録する。

## Decision

### 1. 全体構成
- Backend: Node.js 24 + Express 5 + TypeScript。Frontend: Vanilla TypeScript + Vite + Mind Elixir。DB: PostgreSQL（本番は Aurora）。
- React / Vue 等のフレームワークは導入しない。
- 本番は Nginx（443）→ Express（127.0.0.1:3000）→ Aurora / SES。Express が `dist-frontend` も静的配信する。

### 2. Backend の層構成
- `src/presentation/`（`*_router.ts`）: ルーティング・バリデーション・レスポンス整形。
- `src/dataaccess/`（`*_gateway.ts` / `*_record.ts`）: SQL とレコード表現。
- この2層は暫定ベースラインとし、必要に応じて段階的に分割する。
- DB 接続はプールを使わず、ハンドラごとに `ConnectToDatabase()` で生成し `finally` で閉じる。gateway は接続を引数で受け取る。

### 3. ドメインモデル
- `User` が複数の `Session` と `MindMap` を持ち、`MindMap` が複数の `Node` を含む。`Node` は `parent_id` で自己参照し、並びは `sort_order` で表す。
- 永続化は `users` / `sessions` / `access_tokens` / `refresh_tokens` / `mind_maps` / `nodes` の6テーブル。

### 4. URL と API の契約
- ページ URL と API URL を分離する（API は `/api/...`）。
- API は DB の形（正規化済み）で JSON を返す。Mind Elixir 形式への変換は Frontend のアダプターが担う。
- `GET /api/mind-maps/:mindMapsId` は `{ id, name, nodes }` をラップせずに返す。

### 5. 認証・認可
- 方式は ADR 0005 に従いセッションベース（HttpOnly Cookie + CSRF トークン + Origin / Referer 検証）。
- 検証順は Origin 検証 → 認証（401）→ CSRF 検証（403）→ 所有者認可（403 / 404）。
- 所有者認可は `router.param` で全ルートに強制する（default deny）。

### 6. Frontend
- `frontend/main.ts` が pathname に応じて `pages/*.ts` を動的 import する手書きルーティングとする。
- ページ追加時は `frontend/main.ts` と `src/index.ts`（SPA ルート）の両方を更新する。

## Consequences
- 全体像を本 ADR と README の図で把握できる。個別の詳細は ADR 0001〜0012 を参照する。
- フレームワークを使わないため、ルーティングや状態管理は自前実装の保守が必要になる。
- 層構成の分割や認証方式の変更時は、新番号の ADR を追加し、本 ADR を Superseded にする。

## Related
- ADR 0001〜0004: ノード API の方針
- ADR 0005〜0009: 認証・認可
- ADR 0010: メール配信
- ADR 0012: AWS 権限分離

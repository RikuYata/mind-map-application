# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 概要

マインドマップ Web アプリ。Backend は Node.js (24, `.tool-versions`) + Express 5 + TypeScript、Frontend は Vanilla TypeScript + Vite + MindElixir、DB は PostgreSQL。
React/Vue 等のフレームワークは明示的な指示がない限り導入しない。

## 応答スタイル（Genshijin）

トークン消費を抑えつつ、明確で実用的な日本語で応答する。

- 冗長な説明より、簡潔で自然な日本語。正しく伝わる最小限の分量にとどめる。
- 依頼内容・既知の文脈・既出の情報を繰り返さない。価値がない限り前置き・まとめ・結論を付けない。
- 短文・箇条書き・凝縮した技術説明を優先。周辺コードから明らかな実装詳細は省く。
- 標準構文・一般的な API・基礎概念は、求められない限り説明しない。
- 生成コードに不要なコメントを付けない。コメントはコードの言い換えではなく、意図・制約・非自明な挙動を書く。
- リポジトリで確立済みの日本語用語・命名・UI ラベル・言い回しを踏襲し、英語の直訳より製品文脈で自然な用語を選ぶ。
- 変更は依頼範囲に絞る。無関係なリファクタリング・整形・再構成をしない。既存コードの編集はファイル全体の書き直しより小さな差分で。
- 新規導入より、既存の抽象・関数・型・パターンの再利用を優先。
- 必要または明示的な依頼がない限り、ドキュメント・テスト・サンプル・追加ファイルを生成しない。
- 十分な文脈があれば、不要な確認質問をせずに進める。

優先順位: **正確性 > 保守性 > リポジトリとの一貫性 > トークン効率 > 追加説明**

## コマンド

```bash
docker compose up -d          # PostgreSQL (host:5433 既定) + MailDev (SMTP:1025, Web UI:1080)
npm run dev                   # Backend (tsx watch, :3000)
npm run dev:client            # Vite dev server (:5173, /api を :3000 へプロキシ)
npm run dev:all               # 上記2つを同時起動
npm run build                 # tsc → dist/
npm run build:client          # vite build → dist-frontend/ (Express が静的配信)
npm test                      # vitest run (tests/**/*.test.ts)
npx vitest run tests/backend/auth/login.test.ts   # 単一ファイル
npx vitest run -t "テスト名"                       # 名前で絞り込み
```

- Lint/formatter は未設定。型チェックは `npm run build`（backend）、frontend は `npx tsc -p frontend`（`noEmit`）。
- テストは **実 DB (`DATABASE_URL`) に接続する統合テスト**。事前に `docker compose up -d` が必要。DB 共有による競合を避けるため `fileParallelism: false` で直列実行。`.env.example` の `POSTGRES_PORT`/`DATABASE_URL` は 5432、compose の既定公開ポートは 5433 なので `.env` を合わせること。
- テストは `express()` にルータを直接載せてポート 0 で起動し `fetch` で叩くパターン（`tests/backend/auth/test_helpers.ts`）。リクエストには `Origin: http://localhost:5173` が必須。
- スキーマは `db/init/*.sql` がコンテナ初回起動時にのみ適用される。変更を反映するには volume 削除（`docker compose down -v`）が必要。本番 (Aurora) に `01_schema.sql` を流してはいけない。

## アーキテクチャ

### Backend (`src/`)
- `src/index.ts`: ルータ登録、`dist-frontend` の静的配信、SPA ページルート (`/`→`/mind-maps` 303 リダイレクト、`/mind-maps`、`/mind-maps/:mindMapsId` は `index.html` を返す)。新ルータはここに登録する。
- `presentation/`（`*_router.ts`）: HTTP ルーティング・バリデーション・レスポンス整形。`dataaccess/`（`*_gateway.ts` / `*_record.ts`）: SQL。この2層は暫定ベースラインで、必要に応じ段階的に分割してよい。
- DB 接続はプールを使わず、ハンドラごとに `ConnectToDatabase()` で `pg.Client` を生成し `finally` で `conn.end()` する。gateway は `conn` を引数で受け取る。
- 認証は `auth_router.ts` に集約（セッションベース、ADR 0005）:
  - ログイン時に `session_id` / `access_token`(15分) / `refresh_token`(7日) を HttpOnly Cookie、`csrf_token` を JS から読める Cookie で発行。トークンは SHA-256 ハッシュで DB 保存。
  - `validateBrowserOrigin`: Origin/Referer が許可リストにないと 403（Origin 無しも 403）。許可リストは開発時 localhost:5173/3000、本番は `FRONTEND_BASE_URL`。
  - `requireAuthSession` → `requireValidSession` → `csrfProtection`（`x-csrf-token` ヘッダーと Cookie の一致）を他ルータも import して `/api/mind-maps` に適用。
  - パスワードリセットメールは `mail_sender.ts` の `createMailSender()`: production は SES（`AWS_REGION`, `SES_FROM_EMAIL` 必須）、それ以外は SMTP（MailDev）。
- 所有者認可は `resource_owner.ts`。`router.param("mindMapsId"/"nodesId")` で全ルートに強制（default deny）。ステータスは 未認証 401 / 他人の所有 403 / 不存在 404。

### Frontend (`frontend/`)
- `main.ts` が pathname で `pages/*.ts` を動的 import し `init()` を呼ぶ手書きルーティング。ページ追加時は `main.ts` と `src/index.ts`（SPA ルート）の両方を更新。
- 保護ページは `auth_guard.ts` の `requireSession()`（401 で `/login` へ）、変更系 fetch には `csrf.ts` の `csrfHeaders()` を付与。
- `node_id_sync.ts`: MindElixir 側の一時ノード ID とサーバ採番 ID の同期（ADR 0004、`tests/frontend/node/` にテストあり）。

## 守るべき契約

- ページ URL と API URL を分離（API は `/api/...`、ブラウザ遷移先にしない）。`/mind-maps/new` は不要。一覧の「新規作成」は `POST /api/mind-maps` → 201 の id で `/mind-maps/:id` へクライアント遷移。
- `GET /api/mind-maps/:mindMapsId` は `{ id, name, nodes }` をラップせずに返す。node は `id, mindmap_id, text, parent_id, sort_order` を維持（frontend の MindElixir 変換が依存）。
- 仕様の正: `docs/openapi.yaml`, `docs/webapi-design.md`, `docs/page-url-and-endpoint-design.md`, `docs/adr/`。方針変更時は新番号で ADR を追加し、既存 ADR は上書きせず Superseded にする（`docs/adr/README.md` の索引も更新）。
- スキーマ変更は `db/init/` に連番 SQL を追加し、後方互換を保つ。

## 規約

- backend ファイル名は lower_snake_case。変数・関数・メソッドは camelCase、クラスは PascalCase、クラスフィールドは `_camelCase`。
- コミットメッセージ: `<type>(<scope>): <日本語の命令形概要>`（scope 省略可）。type は feat/fix/docs/style/refactor/test/chore/perf/build/ci。1コミット1目的。
- 本番構成（EC2 + Nginx + systemd、Aurora、SES）とデプロイ手順は `docs/deployment-guide.md`。

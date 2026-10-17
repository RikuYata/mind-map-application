# Mind Map Application

マインドマップを作成・編集できる Web アプリケーションです。ユーザー登録・ログインのうえ、自分専用のマインドマップを作成し、ノードの追加・編集・削除ができます。

## デモ

![demo](docs/assets/demo.gif)

## 主な機能

- 認証: 会員登録 / ログイン / ログアウト / パスワードリセット（メール送信）
- マインドマップ一覧・新規作成・削除・タイトル変更
- マインドマップ編集: ノードの追加・テキスト編集・削除
- 自分が作成したマインドマップのみ参照・操作可能（所有者認可）

詳細は [docs/features.md](docs/features.md) を参照してください。

## 技術スタック

| 区分     | 技術                                                                                     |
| -------- | ---------------------------------------------------------------------------------------- |
| Frontend | Vanilla TypeScript / Vite / [Mind Elixir](https://github.com/SSShooter/mind-elixir-core) |
| Backend  | Node.js 24 / Express 5 / TypeScript / pg / bcrypt / cookie-parser                        |
| Database | PostgreSQL 17（本番: Amazon Aurora PostgreSQL）                                          |
| メール   | Nodemailer（開発: MailDev）/ Amazon SES（本番）                                          |
| テスト   | Vitest（実 DB を使う統合テスト）                                                         |
| インフラ | AWS EC2 / Nginx / systemd / Let's Encrypt                                                |

React / Vue 等のフレームワークは使用していません。Mind Elixir の選定理由は [docs/technology-stack.md](docs/technology-stack.md) を参照してください。

## システム構成

### 本番

```mermaid
flowchart LR
  U[利用者] -->|HTTPS :443| N[Nginx<br/>EC2]
  N -->|http://127.0.0.1:3000| A[Express + TypeScript<br/>EC2 / systemd]
  A --> D[(Amazon Aurora<br/>PostgreSQL)]
  A --> S[Amazon SES]
```

Express は Nginx からの localhost 接続のみ受け付け、静的ファイル（`dist-frontend`）も配信します。

### 開発

`docker compose` で PostgreSQL と MailDev（SMTP: 1025 / Web UI: 1080）を起動し、Backend（:3000）と Vite dev server（:5173、`/api` を :3000 へプロキシ）を実行します。

## 設計

### アーキテクチャ

- Backend: `src/presentation/`（ルーティング・バリデーション・レスポンス整形）と `src/dataaccess/`（SQL）の2層
- Frontend: `frontend/main.ts` が pathname に応じて `frontend/pages/*.ts` を動的 import する手書きルーティング
- ページ URL と API URL を分離（API は `/api/...`）
- API は DB の形（正規化済み）で JSON を返し、Mind Elixir 形式への変換はフロントのアダプターで行う

Backend のドメインモデルです（◇ = has-many、属性・メソッドは省略）。詳細（ドメイン層とアプリケーション層）: [docs/domain-model.drawio](docs/domain-model.drawio)、[ADR 0013](docs/adr/0013-system-architecture-overview.md)

```mermaid
classDiagram
  direction LR
  namespace application {
    class AuthService
    class MindMapService
    class NodeService
  }
  namespace domain {
    class User["ユーザー (User)"]
    class Session["セッション (Session)"]
    class MindMap["マインドマップ (MindMap)"]
    class Node["ノード (Node)"]
  }

  User o-- Session : has-many
  User o-- MindMap : has-many
  MindMap o-- Node : has-many
  Node o-- Node : 親子

  AuthService ..> User
  AuthService ..> Session
  MindMapService ..> MindMap
  NodeService ..> Node
```

### 認証・認可

セッションベース認証を採用しています（[ADR 0005](docs/adr/0005-authentication-architecture.md)）。

- `session_id` / `access_token`（15分）/ `refresh_token`（7日）を HttpOnly Cookie で発行し、トークンは SHA-256 ハッシュで DB に保存
- CSRF 対策: `csrf_token` Cookie と `x-csrf-token` ヘッダーの一致検証
- `/api` 配下で Origin / Referer 検証（許可リスト外は 403）
- 所有者認可は `router.param` で全ルートに強制（default deny）。未認証 401 / 他人の所有 403 / 不存在 404

概念図（詳細: [docs/auth-conceptual-map.drawio](docs/auth-conceptual-map.drawio)、シーケンス図: [docs/auth-sequence-diagram.md](docs/auth-sequence-diagram.md)）:

```mermaid
flowchart LR
  B[ブラウザ] -->|"① ログイン"| A[Backend API<br/>認証ミドルウェア]
  A -->|"Cookie 発行"| B
  B -->|"② API リクエスト"| A
  A <-->|"セッション・所有者チェック"| DB[(PostgreSQL)]
  A -->|"200 / 401 / 403 / 404"| B
```

### データモデル

`users` / `sessions` / `access_tokens` / `refresh_tokens` / `mind_maps` / `nodes`。ノードの親子関係は `nodes.parent_id` + `sort_order` で表現します。ER 図: [docs/er.drawio](docs/er.drawio)

```mermaid
erDiagram
  users ||--o{ sessions : "ログイン"
  sessions ||--o{ access_tokens : "発行"
  sessions ||--o{ refresh_tokens : "発行"
  users ||--o{ mind_maps : "所有 (owner_id)"
  mind_maps ||--o{ nodes : "含む (mindmap_id)"
  nodes |o--o{ nodes : "親子 (parent_id)"

  nodes {
    text parent_id "親ノード (NULL = ルート)"
    int sort_order "兄弟間の並び"
  }
```

### API

| メソッド             | パス                                          | 概要                   |
| -------------------- | --------------------------------------------- | ---------------------- |
| POST                 | `/api/auth/register`                          | 会員登録               |
| POST                 | `/api/auth/login`                             | ログイン               |
| GET                  | `/api/auth/me`                                | ログイン中ユーザー取得 |
| POST                 | `/api/auth/logout`                            | ログアウト             |
| POST                 | `/api/auth/password-reset/request`            | パスワードリセット要求 |
| POST                 | `/api/auth/password-reset/confirm`            | パスワードリセット実行 |
| GET / POST           | `/api/mind-maps`                              | 一覧取得 / 新規作成    |
| GET / PATCH / DELETE | `/api/mind-maps/{mindMapsId}`                 | 取得 / 名前変更 / 削除 |
| POST                 | `/api/mind-maps/{mindMapsId}/nodes`           | ノード追加             |
| PATCH / DELETE       | `/api/mind-maps/{mindMapsId}/nodes/{nodesId}` | ノード編集 / 削除      |

仕様の正: [docs/openapi.yaml](docs/openapi.yaml)、[docs/webapi-design.md](docs/webapi-design.md)

### 設計判断（ADR）

設計判断は [docs/adr/](docs/adr/README.md) に記録しています（ノード ID 採番、バリデーション、認証方式、メール配信方式、AWS 権限分離など）。

## ディレクトリ構成

```text
.
├── src/                 # Backend (Express)
│   ├── presentation/    #   *_router.ts
│   └── dataaccess/      #   *_gateway.ts / *_record.ts
├── frontend/            # Frontend (Vite)
│   └── pages/           #   ページ単位のモジュール
├── db/init/             # スキーマ・シード SQL
├── tests/               # Vitest (backend / frontend)
└── docs/                # 設計ドキュメント・ADR・OpenAPI
```

## セットアップ

前提: Node.js 24（`.tool-versions`）、Docker

```bash
npm install
cp .env.example .env
docker compose up -d     # PostgreSQL + MailDev
npm run dev:all          # Backend :3000 + Vite :5173
```

- ブラウザで http://localhost:5173 を開きます。
- `.env.example` の `POSTGRES_PORT` / `DATABASE_URL` は 5432、compose の既定公開ポートは 5433 です。`.env` で揃えてください。
- スキーマ（`db/init/*.sql`）はコンテナ初回起動時にのみ適用されます。変更を反映するには `docker compose down -v` で volume を削除してください。
- パスワードリセットメールは MailDev（http://localhost:1080）で確認できます。

### ビルド

```bash
npm run build          # Backend (tsc → dist/)
npm run build:client   # Frontend (vite → dist-frontend/)
npm start
```

## テスト

```bash
docker compose up -d   # 実 DB に接続するため事前に必要
npm test
```

DB 共有による競合を避けるため、テストファイルは直列実行です。

## デプロイ

EC2 + Nginx + systemd + Aurora + SES 構成です。手順は [docs/deployment-guide.md](docs/deployment-guide.md) を参照してください。

> 本番（Aurora）に `db/init/01_schema.sql` を流さないでください。

## ドキュメント

| ドキュメント                                                                 | 内容                            |
| ---------------------------------------------------------------------------- | ------------------------------- |
| [docs/features.md](docs/features.md)                                         | 機能一覧                        |
| [docs/technology-stack.md](docs/technology-stack.md)                         | 技術スタックと選定理由          |
| [docs/page-url-and-endpoint-design.md](docs/page-url-and-endpoint-design.md) | ページ URL / エンドポイント設計 |
| [docs/webapi-design.md](docs/webapi-design.md)                               | Web API 設計                    |
| [docs/openapi.yaml](docs/openapi.yaml)                                       | OpenAPI 定義                    |
| [docs/adr/](docs/adr/README.md)                                              | 設計決定記録                    |
| [docs/deployment-guide.md](docs/deployment-guide.md)                         | 本番デプロイ手順                |

## 今後の予定

- 他ユーザーの公開マインドマップの閲覧
- AI によるマインドマップ自動生成
- 複数人での同時編集
- マインドマップからのクイズ作成
- API 統合テストの拡充

## ライセンス

ISC

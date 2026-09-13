# ADR 0011: フロントエンドのログイン画面遷移方式を定める

- Status: Accepted
- Date: 2026-09-13

## Context

- [docs/page-url-and-endpoint-design.md](../page-url-and-endpoint-design.md) では `/login` への未認証誘導が方針として定義済みだが、フロントエンド実装（`frontend/pages`）には対応するページ・遷移ロジックが存在しない。
- 現行フロントエンドは Vanilla TypeScript + Vite 構成で、`frontend/main.ts` がパスに応じて `pages/mind_map_list.ts` / `pages/mind_map_edit.ts` を動的 import する単純なルーターになっている。
- 認証はセッション Cookie（HttpOnly）ベースであり（ADR 0005, 0009）、フロントエンドはトークンを保持せず `GET /api/auth/me` 等のAPI応答（401/403）で認証状態を判定する必要がある。
- 401（未認証）と403（権限なし）を区別せずに扱うと、認可エラー時にもログイン画面へ飛ばしてしまい、ユーザーに誤った状態を提示する懸念がある。

## Decision

1. `/login` を新規ページとして追加し、`frontend/main.ts` のルーティング分岐に組み込む。
   - ログインページは既存の `renderAppShell`（[app_shell.ts](../../frontend/pages/app_shell.ts)）を再利用して構成する。
2. 保護対象ページ（`/mind-maps`, `/mind-maps/:mindMapsId`）の `init()` は、ページ描画前に認証状態を確認する。
   - 401 を受けた場合は `window.location.replace("/login")` で強制遷移する（default-deny）。
   - 403 を受けた場合はリダイレクトせず、ページ内にエラー表示する。
3. ログインフォームは `POST /api/auth/login` を `credentials: "include"` で呼び出す。
   - 成功時は `/mind-maps` へ遷移する。
   - 失敗時は既存の [toast.ts](../../frontend/toast.ts) でエラー表示し、遷移しない。
4. 401/403判定と `/login` へのリダイレクト処理は、各ページに重複実装せず共通ヘルパー（例: `frontend/auth_guard.ts`）に集約する。
5. トークン・セッション情報は localStorage/sessionStorage に保存しない。認証状態の保持は引き続き HttpOnly Cookie に一任する。

## Consequences

### Positive
- 未認証アクセス時の挙動が全保護ページで統一され、実装の重複・不整合を防げる。
- 401/403を区別することで、権限エラー時に不必要なログイン画面遷移が発生しない。
- 既存のページ構成・命名規則（`pages/*.ts`, `app_shell.ts`）を踏襲するため、学習コストと実装コストが小さい。

### Negative
- 保護ページの初期表示時に認証確認APIの往復が発生し、初回描画がわずかに遅くなる。
- 共通ガードヘルパー導入までは、各ページで個別に401判定コードが必要になる過渡期がある。

## Follow-up
- `frontend/auth_guard.ts`（仮称）の実装
- `/register`, `/password-reset`, `/password-reset/confirm` ページの同様の実装（別ADRまたは本ADR拡張で対応）

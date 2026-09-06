# ADR 0009: 認証実装の現行状態と要件差分を明文化する

- Status: Accepted
- Date: 2026-08-27
- Last updated: 2026-09-06
- Supersedes: 0005, 0006, 0007, 0008

## Context

- 2026-08-27 時点で、認証基盤の実装は `users` / `sessions` / `access_tokens` / `refresh_tokens` を用いた Cookie ベースのセッション認証まで進んでいる。
- 既存の ADR 0005 ではセッションベース認証と OAuth2/OIDC の将来拡張方針が定義されており、0006 〜 0008 は実装チェックリストと運用ポリシーを補足している。
- その一方で、現行コードでは一部の設計要件が実装済み、他の要件は未実装のまま残っている。
- ここでの ADR 0009 は、設計の最終決定を上書きするのではなく、現時点で「受け入れられる実装状態」と「未完了の差分」を明確にするための現行状態ドキュメントとして扱う。
- 目的は、設計としての意思決定と実装の現実のギャップを見える化し、今後の追加開発を安全に進めることである。

## Decision

1. 認証方式の基本方針は維持する。
   - MVP はセッションベース認証を採用する。
   - OAuth2/OIDC は将来拡張候補とし、現行実装には含めない。
   - 全 API を保護対象とし、未認証時は 401 を返す。

2. Cookie ベースのサーバー側セッションを現行標準とする。
   - `session_id` はサーバー側でランダムな文字列を生成し、`sessions` テーブルに保存する。
   - `access_token` と `refresh_token` は平文を Cookie に格納し、DB にはハッシュを保存する。
   - `HttpOnly`, `Secure`, `SameSite=Lax` を基本設定とする。
   - CSRF トークンは状態変更 API に対して `X-CSRF-Token` と比較検証する。

3. 認可は所有者ベースに統一する。
   - 認証済みユーザーの `req.user.id` を真実の主体情報とし、`req.body.user_id` などのクライアント入力は認可材料にしない。
   - `mind_maps.owner_id` を基準に所有者確認を行う。
   - 対象が存在しない場合は 404、所有者でない場合は 403 を返す。

4. 現行の実装済みフローを正式な運用基準とする。
   - 登録、ログイン、ログアウト、セッション更新、`/api/auth/me` の確認、CSRF 検証は現行コードの挙動を正とする。
   - `POST /api/auth/session/refresh` は `requireValidSession` の前段で処理し、`refresh_token` のローテーションと再利用検知を行う。
   - refresh 失敗時は 401 を返し、異常利用時は当該セッションを失効させる。

5. 未実装・将来対応の範囲を明示する。
   - 同一ユーザーの同時有効セッション数上限 5 の制御は未実装。
   - ノードの owner_id 認可を含む全リソース一貫認可は継続タスクとする。
   - すべての設計完了要件が揃うまでは、認証機能を「MVP 実装済み」ではあるが「完全対応済み」ではないと扱う。

## Consequences

### Positive
- セッションベース認証の設計意図と実装状況が一致している。
- 今後の実装タスクが明確になり、レビューやデバッグがしやすくなる。
- 既存の ADR を上書きせず、現行状態を新しい記録として残せる。

### Negative
- 一部のセキュリティ要件は残タスクとして残る。
- 実装済みと未実装の境界が明確になるため、認証機能の「完成度」を誤って解釈しないように注意が必要である。

## Current implementation status

### Implemented
- [x] メール正規化とパスワードハッシュ化を含むユーザー登録
- [x] セッション発行を含むログイン（失敗回数管理・ロックアウトの永続化を含む）
- [x] Cookie ベースのセッションとアクセス/リフレッシュトークン発行
- [x] リフレッシュトークンのローテーションと再利用検知
- [x] `/api/auth/me` によるセッション確認
- [x] 状態変更 API 向けの CSRF トークン検証
- [x] 認証チェックと有効セッション確認を分離した認証ミドルウェア
- [x] `mind_maps.owner_id` に基づく所有者ベース認可のパターン
- [x] パスワードリセットのリクエスト発行（reset token 生成・ハッシュ化・30分有効期限・メール送信、メール列挙攻撃対策として常に同一レスポンス）
- [x] `password-reset/confirm`（SHA-256によるトークン照合、5回失敗でトークン無効化、パスワード更新後の全セッション・トークン即時失効）
- [x] logout ハンドラが `sessions` / `access_tokens` / `refresh_tokens` を `revoked_at = NOW()` で失効させる（Cookie クリアと合わせてサーバー側セッションも無効化）
- [x] 同一ユーザーの同時有効セッション数上限 5 の強制（ログイン時に最古の超過セッションを自動失効）
- [x] パスワード変更時の全セッション即時失効（`auth_version` インクリメント + sessions/access_tokens/refresh_tokens の revoke）

### Known regressions (要修正)
- [x] ログインのロック更新クエリが正規化前の `email` を条件に使用しており、`normalizedEmail` に統一する必要がある

### Deferred / future work
- [ ] リセットトークンの再発行時の既存トークン失効、レート制限
- [ ] 権限変更時の全セッション失効（ロール/権限概念自体が未導入）
- [x] すべての操作に対するノード単位の所有者確認の完全実装
- [ ] 監査保持ポリシーの自動化とクリーンアップジョブの整備

## References

- docs/adr/0005-authentication-architecture.md
- docs/adr/0006-authentication-implementation-checklist.md
- docs/adr/0007-authentication-data-retention.md
- docs/adr/0008-authentication-error-handling.md
- src/presentation/auth_router.ts

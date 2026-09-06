# ADR 0006: 認証実装の未対応項目と完了チェックリストを明文化する

- Status: Accepted
- Date: 2026-08-14
- Last updated: 2026-09-06
- Superseded by: 0009 (現行状態のサマリは 0009 を参照。本ドキュメントのチェックリストは実装レビューの詳細トラッキング用に維持)

## Context

現在の実装では、登録とログインの雛形は存在するが、認証・認可の設計要件が ADR 0005 で定義された状態まで未完了である。

策定当初は以下の点が未対応であった。

- Cookie の有効期限とセッション管理が ADR の定義と一致していない
- CSRF トークンの生成はあるが、検証が未実装である
- 認証ミドルウェアと認可ミドルウェアが未実装である
- logout / refresh / me / password-reset の API が未実装である
- owner_id ベースの認可判定と 401 / 403 / 404 の使い分けが未確定である
- ロックアウト・失効・ローテーションの安全性が未実装である

この ADR は設計変更を増やすものではなく、現行実装と ADR 0005 のギャップを修正するための明確な実装チェックリストとして扱う。

2026-08-26 時点では、CSRF 検証・認証/認可ミドルウェア・logout・refresh（AT/RT ローテーションと再利用検知）は実装済みである。一方、`/api/auth/me` とパスワードリセット系 API は未実装（501）のまま残っており、同時セッション数上限、パスワード変更時/権限変更時の全端末セッション失効、nodes への owner_id 認可は未着手である。

2026-08-30 時点で以下の差分が判明した。
- `password-reset/request` は実装済み（reset token 生成・bcrypt ハッシュ化・30分有効期限・メール送信）になった。`password-reset/confirm` は引き続き未実装（501）。
- ログイン失敗時の `failed_login_count` / `locked_until` は計算のみで DB へ UPDATE されておらず、アカウントロックが実質的に機能していない（重大な後退）。
- logout ハンドラは Cookie のクリアのみを行い、`sessions` / `access_tokens` / `refresh_tokens` の revoke クエリが存在しない。盗まれた Cookie がログアウト後も有効なまま残る（重大な後退）。

2026-09-03 時点でコードを再確認し、上記 3 点の後退はすべて解消されていることを確認した（`password-reset/confirm` 実装済み、`failed_login_count`/`locked_until` の永続化済み、logout での revoke クエリ実装済み）。詳細は下記チェックリストおよび ADR 0009 を参照。

## Decision

1. 既存の ADR 0005 の決定事項を維持する。
   - MVP はセッションベース認証を採用する
   - 全 API を保護対象とする
   - owner_id を基準に認可を行う
   - CSRF 対策は SameSite だけでなくトークンベースと Origin / Referer 検証を併用する
   - token は平文を Cookie に保持し、DB には hash を保存する

2. 実装上の未対応項目を、完了判定可能なチェックリストとして扱う。
   - すべての未完了項目を明示し、レビュー時に状態を確認する
   - 実装完了前に本番相当の認証 API を開放しない

3. 「認証完了」と見なす条件は以下とする。
   - 未認証時 401
   - 認可なし時 403
   - 対象なし時 404
   - セッション、トークン、リセットトークン、パスワードがハッシュ化されている
   - Cookie 設定が Secure / HttpOnly / SameSite に従っている
   - CSRF トークン対策が state-changing API で必須である

## Required implementation checklist

### A. ログイン / セッション初期化
- [x] ログイン成功時に session_id をサーバー側で明示的に生成し、sessions テーブルへ保存する
- [x] session_id は DB の連番 ID をそのまま使わず、ランダムな opaque な文字列を使用する
- [x] session_id に 7 日の expires_at を設定する
- [x] access_token を生成し、access_tokens テーブルへ token_hash を保存する
- [x] access_token の有効期限は 15 分とする
- [x] refresh_token を生成し、refresh_tokens テーブルへ token_hash を保存する
- [x] refresh_token の有効期限は 7 日とする
- [x] Set-Cookie で session_id, access_token, refresh_token, csrf_token を返す
- [x] session_id と access_token は HttpOnly / Secure / SameSite を設定する
- [x] csrf_token は短命で、HttpOnly ではなくブラウザ JS から読める形にする
- [x] 登録済みユーザーが存在しない場合は 401 を返す
- [x] パスワード不一致時は 401 を返し、failed_login_count を更新する（`UPDATE users SET failed_login_count = ...` で永続化済み）
- [x] ロック時は 423 を返す（`locked_until` を永続化し、ログイン時に 423 分岐へ到達する）

### B. CSRF 対策
- [x] Origin / Referer をすべての API リクエストに対して検証する
- [x] 運用上の例外が必要な場合は、個別 API ごとに明示したうえで許可する
- [x] CSRF トークン検証はログイン後の認証済み状態変更 API に対してのみ適用する
- [x] Cookie の csrf_token と request header の X-CSRF-Token を比較する
- [x] 一致しない場合は 403 を返す
- [x] SameSite だけに依存しない
- [x] ログイン API は CSRF トークン未発行の前提のため、Origin / Referer と SameSite による防御を必須とする

### C. 認証ミドルウェア
- [x] Cookie から session_id と access_token を取得する
- [x] sessions で session_id の存在と expires_at / revoked_at を確認する
- [x] access_tokens で対応する最新 token を取得する
- [x] bcrypt.compare(rawAccessToken, token_hash) で一致確認する
- [x] 検証に失敗した場合は 401 を返す
- [x] req.user = { id: user_id } を設定する

### D. 認可ミドルウェア
- [x] mind_maps の対象 id を解決する
- [x] mind_maps.owner_id の一致確認を行う
- [x] 認可失敗時は 403 を返す
- [x] 対象が存在しない場合は 404 を返す
- [x] すべての状態変更 API と参照 API に対して default deny を適用する（`router.param("mindMapsId"/"nodesId", ...)` によりルート定義側での書き忘れを構造的に排除）
- [x] nodes の owner_id ベース認可を同様に適用する

### E. セッション失効・ローテーション
- [x] `POST /api/auth/session/refresh` は `requireValidSession` を経由させず、`requireAuthSession` + `csrfProtection` の後段に登録する（ADR 0005 Decision 11）
- [x] refresh ハンドラ自身が `session_id` + `refresh_token` を `refresh_tokens` テーブルと照合する専用ロジックを持つ
- [x] logout API で session_id / access_token / refresh_token を失効させる（`revoked_at = NOW()` の UPDATE を Cookie クリアと同一トランザクションで実行）
- [x] logout は冪等であり、対象 row が 0 件でも成功とみなす
- [x] refresh API で refresh_token のローテーションを実装する
- [x] 使用済みの古い refresh token を revoked_at で失効させる
- [x] 新しい refresh token と access token を再発行する
- [x] 同一ユーザーの同時有効セッション数上限 5 を守る（ログイン時に最古の超過セッションを自動失効）
- [x] パスワード変更時に全セッションを失効させる（`password-reset/confirm` で `auth_version` インクリメントおよび sessions/access_tokens/refresh_tokens の revoke を実装済み）
- [ ] 権限変更時に全セッションを失効させる（ロール/権限概念自体が現行スキーマに未導入のため対象機能なし）

### F. パスワード / リセット実装
- [x] パスワードは bcrypt でハッシュ化して保存する
- [x] reset token はハッシュ化して保存する（`password-reset/request` で bcrypt hash を保存）
- [x] リセットトークンの有効期限は 30 分とする
- [ ] 再発行時に既存未使用トークンを失効させる（現状は無条件で上書きのみ、明示的な失効ロジックなし）
- [x] 5 回失敗したらトークンを失効させる（`FOR UPDATE` 行ロック下でトークン一致後の検証失敗を `password_reset_failure_count` に加算し、上限到達で `password_reset_token_hash` をクリア）
- [ ] 同一アカウントの短時間連続発行をレート制限する
- [x] `password-reset/confirm` の実装（SHA-256 トークン逆引き、パスワード更新、全端末セッション/トークン失効を実装済み）

### G. HTTP レスポンスとエラー設計
- [x] 401 は未認証または認証失敗
- [x] 403 は認証済みだが権限がない
- [x] 404 は対象が存在しない
- [x] エラーオブジェクトそのものをレスポンスに出力しない（全ハンドラで固定メッセージのみ返却済み）
- [x] 内部エラーはサーバーログへ記録し、外部には固定メッセージのみ返す（`console.error` でログ記録の上、500 は固定メッセージ）

### H. DB とスキーマ整合
- [x] sessions, access_tokens, refresh_tokens の使い方が ADR と一致している
- [x] revoked_at, replaced_by_token_hash, last_used_at などの監査項目が利用されている
- [x] auth_version / session_version / revoked_session_version の概念が実際の実装と整合する（`password-reset/confirm` での `auth_version` インクリメント、認証ミドルウェア・refresh ハンドラでの `session_version` 不一致検知により実運用で参照されている）
- [x] mind_maps.owner_id が新規作成時に必ず作成者の user_id を設定する

## Consequences

### Positive
- 実装の完了判定が明確になる
- 認証設計の抜け漏れをレビューで発見しやすくなる
- 未実装機能を後続作業として正しく分離できる

### Negative
- 現時点のコードは一部の設計だけ先行しており、実装が未完了であることが明確になる
- 導入初期は CSRF とセッション失効周りの実装工数が増える

## Implementation note

この ADR では、認証機能を「設計として完成した状態」と「実装として完成した状態」を分離して扱う。
実装完了の基準は、ADR 0005 の方針に対して各チェック項目がすべて [x] になった時点とする。

認証周辺の追加開発は、この チェックリストを順番に閉じていく方式が最も安全である。

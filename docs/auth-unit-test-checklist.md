# 認証・認可 単体テスト チェックリスト

対象: `src/presentation/auth_router.ts`, `src/presentation/resource_owner.ts`
根拠: ADR 0005〜0011, `tests/backend/auth/register.test.ts`（既存実装パターン踏襲）

## 1. POST /api/auth/register
- [x] 有効な email/password で 201 + normalizedEmail
- [x] password 8文字未満で 400
- [x] Origin不正で 403
- [x] email形式不正で 400
- [x] email欠落/非string型で 400
- [x] Content-Type が application/json でない場合 400
- [x] 既存メールと重複登録で 409（`23505`ハンドリング）
- [x] email正規化（前後空白・大文字小文字）が重複判定にも反映される

## 2. POST /api/auth/login
- [x] 正しい email/password で 200 + Set-Cookie（session_id, access_token, refresh_token, csrf_token）
- [x] Cookie属性: HttpOnly, Secure(本番相当), SameSite=Lax, 各maxAgeが仕様通り（session/refresh=7日, access=15分）
- [x] 未登録emailで 401
- [x] パスワード不一致で 401 + failed_login_count が加算される
- [x] 失敗5回でアカウントロック（locked_until設定）+ 423
- [x] ロック中のログイン試行は 423
- [x] ロック解除後（locked_until経過後）は再度ログイン試行可能
- [x] ログイン成功時に failed_login_count / locked_until がリセットされる
- [x] 同時有効セッション数が5を超える場合、最古セッションが失効する（sessions/access_tokens/refresh_tokensすべてrevoked_at設定）
- [x] Origin/Referer不正で 403
- [x] Content-Type不正・email/password欠落で 400 or 401（実装の分岐通り）

## 3. CSRF対策 (`csrfProtection`)
- [X] GET/HEAD/OPTIONSはCSRFチェックをスキップする
- [x] state-changing (POST等) で cookie の csrf_token とヘッダー x-csrf-token が一致すれば通過
- [x] 一致しない場合 403
- [x] どちらか欠落している場合 403
- [x] 長さが異なるトークン同士でも安全に403判定される（timingSafeEqual前のlength比較）

## 4. Origin/Referer検証 (`validateBrowserOrigin`)
- [x] Origin/Refererどちらも無い場合 403
- [x] 許可リスト外のOriginで 403
- [x] 許可リスト内のOriginで通過
- [x] Originが無くRefererのみ許可リスト内の場合に通過する（fallback挙動の確認）
- [x] 不正なURL文字列（URL構築失敗）で 403

## 5. 認証ミドルウェア (`requireAuthSession` / `requireValidSession`)
- [x] session_id または access_token cookie が欠落していれば 401（`requireAuthSession`）
- [x] 有効なsession+access_tokenで `req.user.id` がセットされ次へ進む
- [x] session/access_tokenがDBに存在しない、または期限切れ・失効済みで 401
- [x] access_tokenのbcrypt比較が不一致なら 401
- [x] session_version と auth_version 不一致時、sessions/access_tokens/refresh_tokensを一括失効させたうえで 401
- [x] DBエラー発生時は 401 を返し、詳細をレスポンスに漏らさない

## 6. POST /api/auth/session/refresh
- [x] `requireValidSession` を経由せず `requireAuthSession` + `csrfProtection` 後段で動作する（アクセストークン失効後でも呼べる）
- [x] session_id または refresh_token cookie欠落で 401
- [x] refresh_tokenが期限切れ・失効済みで 401
- [x] session_version と auth_version 不一致時に全失効 + 401
- [x] 有効なrefresh_tokenと不一致（再利用検知）の場合、セッション全体を即時失効しCookieクリア + 401
- [x] 正常時、旧refresh_tokenがrevoked_at設定・replaced_by_token_hashが記録される
- [x] 正常時、rotation_counterがインクリメントされ新しいaccess_token/refresh_tokenが発行される
- [x] 正常時 200 + 新Cookieが返る

## 7. POST /api/auth/logout
- [x] 認証済みユーザーが呼ぶとsessions/access_tokens/refresh_tokensがrevoked_at設定される
- [x] 対象行が0件でも200を返す（冪等性）
- [x] 全Cookie（session_id, access_token, refresh_token, csrf_token）がクリアされる
- [x] 未認証状態で呼ぶと401（`requireValidSession`により保護）

## 8. GET /api/auth/me
- [x] 未認証で401
- [x] 認証済みで200 + email等ユーザー情報を返す
- [x] session失効後は401

## 9. POST /api/auth/password-reset/request
- [x] 存在するemailで200（トークン生成・bcryptハッシュ・30分有効期限を確認）
- [x] 存在しないemailでも200（列挙攻撃対策、レスポンス内容が同一であること）
- [x] email欠落・非string型で200（同様に区別しない）
- [x] メール送信処理が呼ばれる（mailSender呼び出しのモック検証）
- [x] 認証必須ミドルウェアより前段に配置されており未認証でも呼べる

## 10. POST /api/auth/password-reset/confirm
- [x] 有効なtoken+newPasswordで200、password_hash更新・トークンクリアを確認
- [x] 無効/期限切れtokenで400（存在しない場合と区別しないメッセージ）
- [x] 失敗回数上限(5回)到達でトークン失効、以降400
- [x] newPasswordバリデーション失敗時、failure_countが加算される
- [x] 成功時 auth_version がインクリメントされる
- [x] 成功時、対象ユーザーの全sessions/access_tokens/refresh_tokensが失効する（他端末含む）
- [x] FOR UPDATE行ロックにより同一トークンの同時使用（TOCTOU）が防止される（並行リクエストテスト）

## 11. 所有者認可 (`requireMindMapOwner` / `requireNodeOwner`)
- [x] `req.user.id` 未設定（未認証）で401
- [x] 対象mind_mapが存在しない場合404
- [x] owner_idが一致しないユーザーがアクセスすると403
- [x] owner_id一致で正常に`next()`が呼ばれる
- [x] `requireNodeOwner`: mind_map所有者チェック後、nodeがmindmap_id配下に存在しない場合404
- [x] `requireNodeOwner`: 他人のmind_map配下のnode idを流用してもアクセスできない（クロステナント検証）
- [x] DBエラー時は500を返し、詳細を漏らさない

## 12. レスポンス設計共通観点
- [x] 401/403/404の使い分けが全エンドポイントで一貫している
- [x] 500時にerrorオブジェクトそのものを返さない（固定メッセージのみ）
- [x] 内部エラーはconsole.errorでログされる

## 未実装/既知ギャップ（ADR 0006参照、テスト対象外または将来対応）
- リセットトークン再発行時の既存未使用トークン失効ロジック未実装
- パスワードリセットのレート制限未実装

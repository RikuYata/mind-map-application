# ADR 0005: 認証方式はセッションベースを採用し、OAuth2/OIDC は将来拡張とする

- Status: Accepted
- Date: 2026-08-08
- Last updated: 2026-08-31

## Context
- 現在のアプリケーションは、マインドマップの CRUD API を提供しているが、認証・認可の仕組みを持たない。
- MVP では、ユーザーごとに自分のマインドマップだけを作成・編集・閲覧できるようにしたい。
- 本 ADR 策定時点ではまだリリース版がなく、既存のマインドマップデータは破棄してよい前提である。
- 既存の実装基盤は Express + TypeScript で、ブラウザから利用する前提である。
- 認証方式として、A: セッションベース と C: OAuth2/OIDC の 2 案を比較した。
- MVP の対象範囲は、すべての API を保護対象とする。
- 自分だけのマインドマップは、データベースの mind_maps テーブルの owner_id により識別する。
- モバイルクライアント対応は、将来の拡張として検討対象とする。
- ADR で列挙した脅威に対する対策は、MVP ではすべて実装する予定とする。

## Decision Drivers
- MVP では実装コストを抑えつつ、認可の責務を明確にしたい。
- ログイン、ログアウト、セッション失効を扱いやすい方式が望ましい。
- セキュリティは重要だが、まずは「実装の穴が少なく、運用しやすい」方式を優先したい。
- 将来的に外部 IdP 連携が必要になった場合に、移行しやすい構成であること。

## Options Considered

### A. セッションベース（Cookie + サーバー側セッション）
- ユーザー認証状態をサーバー側で保持し、Cookie でセッション ID を渡す。
- ログイン、ログアウト、セッション失効を比較的自然に扱える。
- セキュリティ面では Cookie 設定、CSRF 対策、セッション固定化対策が重要。

### C. OAuth2/OIDC（外部 IdP 利用）
- Google や Auth0 などの外部認証基盤を利用する。
- 認証フローの標準化が進んでおり、一般的にはセキュリティ成熟度が高い。
- 導入・設定・運用負荷が高く、MVP にはやや重い。

## Decision
1. MVP では A を採用する。
   - ユーザー登録、ログイン、ログアウトを実装する。
   - 全ての API を保護対象とし、未認証ユーザーには 401 を返す。
   - セッションはサーバー側で管理し、Cookie でブラウザに保持する。
   - パスワードはハッシュ化し、セッション ID は安全な Cookie 設定で管理する。
  - MVP ではメール認証フローとパスワードリセットを実装する。
  - ユーザー登録時のメール認証は MVP では任意とし、将来的に必須化する。
2. 認可は所有者ベースで実装する。
   - mind_maps に owner_id を持たせ、本人以外のリソースにはアクセスさせない。
   - ノード操作も、対象のマインドマップの所有者に限定する。
   - 所有者判定は mind_maps.owner_id を基準に行う。
   - owner_id は新規作成時に必ず作成者の user_id を設定する。
   - 既存データの backfill は行わず、リリース前の既存マップは削除して再作成する。
   - 認可の対象ユーザーは `req.body.user_id` や `req.body.owner_id` のようなクライアント入力ではなく、`requireValidSession` で設定した `req.user.id` を用いる。
3. 認証と認可の責務を分離する。
   - `requireAuthSession` は「Cookie の有無を確認する門番」だけを担当する。
   - `requireValidSession` は `session_id` と `access_token` を検証し、DB に保存された `sessions` / `access_tokens` と照合して有効なセッションかを確認する。
   - `sessions.user_id` と `access_tokens.user_id` の整合性は DB 制約で担保し、認証ミドルウェアは `session_id` と `access_token` の有効性確認に集中する。
   - `req.user = { id: user_id }` を設定し、失敗時には `401 Unauthorized` を返す。
   - 所有者判定は `requireMindMapOwner` / `requireNodeOwner` のような別ミドルウェアで行い、`403 Forbidden` / `404 Not Found` を返す。
   - ここでいう「認可」は、セッションとトークンの妥当性確認を含む認証的な検証と、リソース所有者判定を分離して扱う。
   - `GET /api/mind-maps` と `POST /api/mind-maps` では、認証済みユーザーの `req.user.id` を使って一覧取得と作成者登録を行う。クライアントから送られた `userId` を認可材料として扱わない。
4. OAuth2/OIDC は将来拡張候補とする。
   - MVP ではセッションベースを採用し、将来 OAuth2/OIDC へ移行する想定とする。
   - すでに外部 IdP を使う前提がある場合や、SaaS/マルチクライアント展開を見据える場合に再検討する。
5. モバイルクライアント対応は将来拡張とする。
   - MVP ではブラウザ向けのセッションベース認証を優先し、モバイル向けの追加要件は後続で検討する。
6. パスワードリセット方式は以下で確定する。
  - リセット要求時にメールで再設定リンクを送信する。
  - リセットトークンの有効期限は発行から 30 分とする。
  - 再発行はユーザー操作（再リクエスト）でのみ行う。
  - 再発行時は既存の未使用トークンを失効させ、同時に有効なトークンは 1 つに限定する。
  - 同一トークンの検証失敗が 5 回に達したら当該トークンを失効させ、再発行を必須とする。
  - 再発行 API にはレート制限（例: 同一アカウントの短時間連続発行制限）を適用する。
7. セッション更新方式はアクセストークン + リフレッシュトークン形式を採用する。
  - アクセストークンは短命で、API 認証に利用する。
  - リフレッシュトークンは長寿で、セッション更新に利用する。
  - アクセストークンの有効期限は 15 分、リフレッシュトークンの有効期限は 7 日とする。
  - アクセストークンは絶対期限で失効し、無操作による自動延長は行わない。
  - アクセストークンは HttpOnly Cookie に格納し、XSS によるトークン窃取を防ぐ。
  - リフレッシュトークンはローテーション方式で更新し、使用済みのトークンは失効させる。
  - リフレッシュトークンの再利用や異常な利用が検知された場合は、当該セッションを失効させる。
  - 同一ユーザーの同時有効セッション数の上限は 5 とし、超過時は最も古いセッションを自動失効させる。
  - パスワード変更時は全端末のセッションを即時失効させる。
  - 権限変更時は全端末のセッションを即時失効させる。
  - 即時失効は、既発行アクセストークンを含めて次回リクエストから認証を拒否できる方式（例: セッション版数/認証版数の不一致判定）で実現する。
8. CSRF 対策は SameSite だけに依存せず、Origin / Referer とトークンベースを組み合わせる。
  - `Origin` / `Referer` の検証はすべての API リクエストに対して基本適用する。
  - 運用上の事情で例外が必要になった場合は、個別の API ごとに明示した上で見直す。
  - CSRF トークン検証は認証済みセッションを持つ状態変更 API に対してのみ適用する。
  - ログイン時にも CSRF 対策は必須とし、`Origin` / `Referer` の検証と `SameSite` を前提にする。
  - ただし、ログイン前は CSRF トークンを発行していないため、ダブルサブミット方式の検証は適用しない。
9. トークン発行は「平文は URL/HTTP Cookie に保持し、DB にはハッシュを保存する」方式を採用する。
  - すべてのトークン値は `crypto.randomBytes(32).toString('hex')` などの暗号学的に安全な乱数で生成する。
  - `session_id` は DB の自動採番の連番ではなく、サーバー側で明示的に生成したランダムな文字列を使い、`sessions.id` に保存する。
  - 生成後、DB には `token_hash` のみを保存し、平文のトークン文字列はレスポンスに出力しない。
  - 生成した生トークンは `Set-Cookie` でブラウザへ返す。`access_token` は `HttpOnly` Cookie、`session_id` も同じく `HttpOnly` Cookie とする。
  - Cookie の有効期限は `access_token` 15 分、`session_id` 7 日、`csrf_token` は短命（例: 1 時間）とする。
  - API 認証時は Cookie に入った生トークンを取り出し、対応する `token_hash` を `bcrypt.compare()` で比較して有効性を確認する。
  - `session_id` の検証は `sessions` テーブルを参照し、`expires_at` と `revoked_at` のチェックを行う。
  - `sessions.id` と `sessions.user_id` の組み合わせには一意制約を持たせ、`access_tokens` と `refresh_tokens` は `(session_id, user_id)` の複合 FK で `sessions(id, user_id)` を参照する。これにより、セッションとトークンの user_id のズレを DB レベルで防ぐ。
  - `access_tokens` / `refresh_tokens` は `expires_at` で失効し、`revoked_at` があるものは認証失敗として扱う。
  - `refresh_token` はローテーション方式で更新し、古い token は `revoked_at` を設定して再利用不可とする。
  - 「同一ユーザーの同時有効セッション数 5 未満」制約は、認証時に `sessions` の件数を確認して超過時に最も古いセッションを失効させてから新規セッションを作成する。
  - **例外**: パスワードリセットトークン（`password_reset_token_hash`）は `bcrypt` ではなく `crypto.createHash('sha256').update(rawToken).digest('hex')` による決定的ハッシュで保存する。理由は Decision 9.1 を参照。
9.1. パスワードリセット確認 API (`POST /api/auth/password-reset/confirm`) はトークン逆引き方式を採用する。
  - リクエストボディは `{ token, newPassword }` のみとし、`email` は含めない。メール列挙攻撃対策・リセットリンクからの情報漏えい最小化のため。
  - サーバーは受け取った `token` を SHA-256 でハッシュ化し、`WHERE password_reset_token_hash = $1 AND password_reset_expires_at > NOW()` で対象ユーザーを 1 件検索する（O(1) 検索）。
  - SHA-256 を採用する理由: トークンは `crypto.randomBytes(32)` による 256bit の高エントロピー値であり、決定的ハッシュでも総当たり・レインボーテーブル攻撃は非現実的である。一方 `bcrypt` はソルトが都度変わるため等価検索ができず、逆引きには全件 `bcrypt.compare` ループが必要になり実装・性能の両面で不利になる。
  - 該当行が見つからない場合は「トークンが無効」として扱い、`400 Bad Request` を返す（存在しないトークンと期限切れ・失効済みトークンを区別しない）。
  - 検証失敗（該当行なし、または期限切れ）が続いた場合の失敗回数カウントは、トークンが一意に特定できないケースがあるため、ユーザー単位ではなく IP ベースまたはグローバルなレート制限で代替する（`password_reset_failure_count` はトークン一致後の後続検証失敗にのみ用いる）。
  - 一致確認後、パスワード更新・`password_reset_token_hash` と `password_reset_expires_at` の NULL クリア・`password_reset_failure_count` のリセットを同一トランザクションで行う。
  - パスワード更新成功時は、Decision 7 の方針に従い当該ユーザーの全セッションを即時失効させる。
10. リフレッシュのフロント発火条件は、AT の有効期限をフロントで測る方式（proactive）ではなく、通常の業務 API 呼び出しが `401` を返したことをトリガーにする方式（reactive）を採用する。
  - `access_token` は `HttpOnly` Cookie のため、フロント JS からは有効期限を直接読み取れない。期限先読み方式を採るには別途期限情報の伝達手段が必要になり、構成が複雑化する。
  - フロント共通 `apiFetch` が業務 API のレスポンスとして `401` を受け取った場合のみ、`POST /api/auth/session/refresh` を 1 回試行する。
  - refresh が成功すれば元の業務 API リクエストを再送し、失敗すればログイン画面へ遷移させる。
  - refresh 専用のポーリングやバックグラウンドタイマーは MVP では導入しない。
11. `POST /api/auth/session/refresh` は `requireValidSession` を経由させない。
  - `requireValidSession` は `access_token` が有効（未失効）であることを前提とするため、AT 失効後に呼ばれる refresh をこの後段に置くと、refresh 自体が `401` になり到達不能になる。
  - refresh は `requireAuthSession`（`session_id` Cookie の有無のみ確認）と `csrfProtection` の後段、`requireValidSession` より前に登録する。
  - refresh ハンドラ自身が `session_id` + `refresh_token` を `refresh_tokens` テーブルと照合し、`bcrypt.compare()` で一致確認する専用の検証ロジックを持つ。この検証が `access_token` 検証の代替として機能する。

### Concrete issuance flow
- ログイン成功時の実装順序は以下の通りとする。
  1. `users` からユーザーを取得し、`password_hash` を `bcrypt.compare()` で検証する。
  2. `session_id` をサーバー側で明示的に生成する（例: `crypto.randomBytes(32).toString('hex')`）。
  3. `sessions` に `id = session_id`, `user_id`, `expires_at` を INSERT する。`sessions.id` は `SERIAL` 連番ではなく、ランダムな opaque な識別子を使う。
  4. `access_token` を生成し、`bcrypt.hash(rawToken, 12)` で `token_hash` を作る。
  5. `access_tokens` に `session_id` / `user_id` / `token_hash` / `expires_at` を INSERT する。
  6. `refresh_token` を生成し、`bcrypt.hash(rawToken, 12)` で `token_hash` を作る。
  7. `refresh_tokens` に `session_id` / `user_id` / `token_hash` / `rotation_counter = 0` / `expires_at` を INSERT する。
  8. `res.cookie('session_id', sessionId, { httpOnly: true, secure: true, sameSite: 'lax' })` を設定する。
  9. `res.cookie('access_token', rawAccessToken, { httpOnly: true, secure: true, sameSite: 'lax' })` を設定する。
  10. `res.cookie('csrf_token', csrfToken, { httpOnly: false, secure: true, sameSite: 'lax' })` を設定する。
  11. 200 または 201 のレスポンスを返す。

### Refresh rotation flow
- `POST /api/auth/session/refresh` は `authRouter.use(requireAuthSession)` の後、`authRouter.use(requireValidSession)` より前に登録する（Decision 11）。`requireAuthSession` と `csrfProtection` は適用するが、`requireValidSession` は適用しない。
- `POST /api/auth/session/refresh` の実装は以下の手順とする。
  1. Cookie から `session_id` と `refresh_token` を取得する。
  2. `refresh_tokens` から `session_id` に紐づく最新 row を検索し、`revoked_at IS NULL` かつ `expires_at > now()` を満たす row を対象にする。
  3. `bcrypt.compare(rawRefreshToken, storedHash)` で一致を確認する。
  4. 一致した場合、新しい `refresh_token` と `access_token` を新規生成する。
  5. 古い `refresh_tokens` row に `revoked_at = now()` と `replaced_by_token_hash = newHash` を設定する。
  6. 新しい `refresh_tokens` row を挿入し、`rotation_counter = old.rotation_counter + 1` とする。
  7. 既存の `access_tokens` を `revoked_at` により失効させ、古い Cookie を削除して新しい Cookie を再設定する。
  8. 失敗時は `401` を返し、異常検知時は該当セッションを失効させる。

### Middleware-level validation
- `requireAuthSession` は以下を行う。
  - Cookie に `session_id` と `access_token` があるかを確認する。
  - どちらかが欠落していれば `401 Unauthorized` を返す。
  - ここでは DB 参照やトークン照合はせず、アクセスの入口判定に専念する。
- `requireValidSession` は以下を行う。
  - Cookie から `session_id` と `access_token` を取得する。
  - `sessions` と `access_tokens` を `JOIN` し、`a.session_id = s.id AND a.user_id = s.user_id` を満たす有効な row を検索する。
  - `sessions.revoked_at IS NULL` / `sessions.expires_at > NOW()` / `access_tokens.revoked_at IS NULL` / `access_tokens.expires_at > NOW()` を確認する。
  - `bcrypt.compare(rawAccessToken, storedHash)` により一致を確認する。
  - `req.user = { id: user_id }` を設定する。
  - 失敗時は `401 Unauthorized` を返す。
  - この `req.user.id` は、以降の所有者判定・一覧取得・リソース作成の真実の主体情報として扱う。
- `requireMindMapOwner` / `requireNodeOwner` は以下を行う。
  - `mind_maps` または `nodes` の対象 ID を解決する。
  - 対象が存在しない場合は `404 Not Found` を返す。
  - `owner_id` を比較し、異なれば `403 Forbidden` を返す。
  - こちらはリソース所有者認可であり、session / token 検証とは別の責務として扱う。
- 実装上の原則: `requireAuthSession` は「門番」、`requireValidSession` は「セッション認証」、`requireMindMapOwner` は「リソース認可」で責務を分離する。
- `POST /api/auth/session/refresh` は例外的に `requireValidSession` を通さず、`requireAuthSession` + `csrfProtection` + refresh 専用の `refresh_token` 照合ロジックで認証する（Decision 11）。

### Implementation note
- この設計により、認証情報の「秘密」部分と「ID」部分を分割し、平文トークンの漏えいを抑えながら Cookie ベースのブラウザ認証を安全に行う。
- `session_id` は `SERIAL` の連番をそのまま Cookie に入れるのではなく、`crypto.randomBytes` などで生成したランダムな opaque な識別子を使う。DB の `sessions.id` はこの値を保持するため、`TEXT` または `UUID` ベースのキーを採用する。
- 例えば、`access_token` はブラウザに保持するが、DB にはハッシュのみ保存するので、DB 漏えい時でも直接のトークン復元が困難になる。
- 実装での主要なライブラリは `crypto` と `bcrypt` を用い、Express の `res.cookie()` と `req.cookies` により Cookie を管理する。

## Consequences

### Positive
- 既存の Express 構成に自然に組み込める。
- ログアウトやセッション失効の実装が比較的容易。
- 認証・認可の最小構成を早く実装できる。

### Negative
- セッション管理や CSRF 対策、Cookie 設定を自前で適切に実装する必要がある。
- API を多様なクライアントから使う前提にはやや不向き。

### Trade-off
- セキュリティ成熟度は OAuth2/OIDC に一歩譲るが、MVP としての実装コストと運用負荷のバランスが良い。

## Security Considerations
- パスワード推測・総当たりに対しては、ログイン試行回数の制限、指数バックオフ、アカウントロックアウトなどの制御を導入する。アカウントロックアウトの解除はロックアウトから 15 分経過後の自動解除とする。
- パスワードは平文で保存せず、`bcrypt` または `argon2` でハッシュ化して保存する。パスワード漏えい時の影響を小さくするため、再利用防止と定期変更の運用も検討する。
- セッション窃取を防ぐため、Cookie は `Secure` / `HttpOnly` / `SameSite` を設定し、セッション有効期限を短く保つ。ログイン時にはセッション ID を再生成し、ログアウト時には即時失効させる。
- セッション固定化対策として、ログイン前後でセッション ID を変える。パスワード変更や権限変更時には既存セッションを失効させる。
- CSRF 対策として、`SameSite` Cookie と CSRF トークンを併用し、必要に応じて `Origin` / `Referer` の検証を行う。
- XSS を防ぐため、入力値はサニタイズし、出力時はエスケープする。可能であれば Content Security Policy (CSP) を導入する。
- IDOR を防ぐため、すべての mind map / node 操作で対象リソースの所有者を確認し、本人以外のアクセスを拒否する。
- 権限昇格を防ぐため、認可はデフォルト拒否・最小権限を前提とし、将来のロール追加を見据えた設計にする。
- SQL インジェクションを避けるため、すべての DB クエリはパラメータ化クエリを使用する。
- 情報漏えいを抑えるため、認証失敗・認可失敗・存在しないリソースに対しては一貫したエラーレスポンスを返し、内部実装情報を外部に漏らさない。

## Implementation Notes
- 追加予定のテーブル:
  - users: ユーザー情報（MVP 最小構成）
    - id
    - email
    - password_hash
    - email_verified_at
    - password_reset_token_hash（SHA-256 による決定的ハッシュ。逆引き検索のため bcrypt ではなく SHA-256 を採用）
    - password_reset_expires_at
    - password_reset_failure_count
    - created_at
    - updated_at
  - sessions: セッション情報（AT/RT を束ねる親エンティティ）
    - id（ランダムなセッション ID、連番ではない）
    - user_id
    - expires_at（リフレッシュトークンの有効期限に合わせる、7日）
    - created_at
    - revoked_at
- 追加予定のカラム:
  - mind_maps.owner_id
- 既存データ移行方針:
  - リリース済みバージョンが存在しないため、既存 mind_maps の互換移行は行わない。
  - DB は初期スキーマから再構築し、必要なら seed データも owner_id 付きで作り直す。
  - サンプルデータを残す場合は、デモ用ユーザーを先に作成してその user_id を owner_id に設定する。
- users テーブルの補足:
  - email は正規化（trim + lowercase）して保存する。
  - email は一意制約（UNIQUE）を設定する。
  - メール認証とパスワードリセットを実装するため、認証状態・リセットトークンを保持する。
  - パスワードリセットトークンは平文保存せず、ハッシュ化して保持する。
  - パスワードリセットトークンのハッシュ化アルゴリズムは、他の認証トークン（access_token / refresh_token）と異なり `bcrypt` ではなく SHA-256 とする。理由は Decision 9.1 を参照（逆引き検索を可能にするため）。
  - リセットトークンには失敗回数カウントを持たせ、5 回失敗で失効させる。
- 追加予定の保護方針:
  - 未認証ユーザーは 401 を返す
  - 認証済みだが所有者でない場合は 403 を返す
  - 対象リソースが存在しない場合は 404 を返す
- 追加予定の認証関連データ構造:
  - sessions: セッション情報
    - id
    - user_id
    - expires_at
    - revoked_at
    - UNIQUE (id, user_id)
  - access_tokens: アクセストークンの発行情報
    - id
    - session_id
    - user_id
    - token_hash
    - expires_at
    - revoked_at
    - created_at
    - FOREIGN KEY (session_id, user_id) REFERENCES sessions(id, user_id)
  - refresh_tokens: リフレッシュトークンの発行情報
    - id
    - session_id
    - user_id
    - token_hash
    - rotation_counter
    - expires_at
    - revoked_at
    - replaced_by_token_hash
    - created_at
    - last_used_at
    - FOREIGN KEY (session_id, user_id) REFERENCES sessions(id, user_id)

## TODO
- [x] users / sessions / access_tokens / refresh_tokens / mind_maps.owner_id の DB スキーマを追加する
- [x] ユーザー登録 API を実装する（email 正規化、UNIQUE 制約、パスワードハッシュ化、任意メール認証）
- [x] ログイン API を実装する（セッション ID 再生成、ログイン試行制限、指数バックオフ、ロックアウト）
- [x] ログアウト API を実装する（サーバー側セッション失効と Cookie 破棄）
- [x] セッション更新方式（AT/RT ローテーション）と失効処理を実装する（`POST /api/auth/session/refresh`）
- [x] 認証ミドルウェアを実装する（HttpOnly Cookie ベースの認証、未認証時 401）
- [x] 所有者ベースの認可ミドルウェアを実装する（mind map の 403 / 404 判定）
- [x] 全 API ルートで 401 / 403 / 404 のレスポンス方針を適用する
- [x] パスワードハッシュ化と安全な保存方式を実装する（bcrypt / argon2、平文保存しない）
- [x] ログイン試行回数制限・指数バックオフ・アカウントロックアウトを実装する
- [x] CSRF 対策・SameSite / Secure / HttpOnly / Origin / Referer 検証を実装する
- [ ] メール認証フローを実装する（MVP では任意、将来必須化を見据える）
- [x] パスワードリセットフローを実装する（SHA-256 ハッシュ化トークンによる逆引き照合、有効期限、5 回失敗で失効、単一有効トークン）
- [ ] パスワードリセット再発行のレート制限（短時間連続発行制限）を実装する
- [x] 既存の mind map API に所有者チェックを追加する
- [x] アクセストークンの HttpOnly Cookie 格納設定を実装する
- [x] 同時セッション数上限（5 セッション）の制御と超過時の最古セッション自動失効を実装する
- [x] アカウントロックアウトの 15 分自動解除を実装する
- [x] パスワード変更時 / 権限変更時の全端末セッション即時失効と版数不一致判定を実装する（パスワード変更時は `auth_version` インクリメント + 全端末失効 + `requireValidSession`/`session/refresh` での版数不一致判定を実装済み。権限（ロール）は現状存在しないため権限変更時の失効は対象外）
- [ ] 将来の OAuth2/OIDC 移行に向けた抽象化ポイントを整理する
- [x] メール送信基盤の選定（SMTP/SendGrid/SES 等）とローカル開発環境での代替手段（Mailpit 等）を決める（Resend を本番、Console 出力を開発環境の代替として実装済み）

## Discussion Notes (2026-08-10)
- 本更新は決定事項の変更を含まない。既存の Decision は維持する。
- パスワードリセットで扱う「リセットトークン」は、OAuth2/OIDC の「リフレッシュトークン」とは別物として扱う。
- リセットトークンの用途は「パスワード再設定の実行」に限定し、セッション更新や API 認証には利用しない。
- トークン有効期限の検討は継続するが、現時点では「期限切れ後に自動更新する設計」は前提にしない。
- セッションの自動延長（無操作延長）を採用するかどうかは、リセットトークン設計とは分離して判断する。
- パスワードリセットは「30分有効・ユーザー操作で再発行・5回失敗で失効・同時有効トークン1つ」に確定した。
- セッション失効方針は、AT 絶対期限（15分）・無操作延長なし・パスワード変更時/権限変更時の全端末即時失効で確定した。
- CSRF 対策は「SameSite Cookie + CSRF トークン + Origin/Referer 検証」の併用で確定した。
- AT のクライアント側格納場所は HttpOnly Cookie に確定した。
- アカウントロックアウトの自動解除時間は 15 分に確定した。
- 同時セッション数の上限は 5 セッションとし、超過時は最も古いセッションを自動失効させることで確定した。
- メール送信基盤の選定は主要機能の実装後に行う方針とした。
- sessions テーブルは AT/RT を束ねる親エンティティとして位置づけることで確定した。
- users テーブルに password_reset_failure_count フィールドを追加することで確定した。

## Discussion Notes (2026-08-25)
- リフレッシュのフロント発火条件を reactive（業務 API の 401 をトリガーに refresh を1回試行）方式で確定した。AT 有効期限をフロントで先読みする proactive 方式は採用しない。
- `POST /api/auth/session/refresh` は `requireValidSession` を経由しない設計で確定した。`requireAuthSession` + `csrfProtection` の後段に登録し、refresh ハンドラ内で `refresh_token` を `refresh_tokens` テーブルと直接照合する。

## Discussion Notes (2026-08-26)
- `POST /api/auth/session/refresh`（AT/RT ローテーション・再利用検知によるセッション失効）と `POST /api/auth/logout`（冪等な失効）の実装を反映し、ADR 0006 のチェックリストを更新した。
- `sessions.auth_version` / `session_version` / `revoked_session_version` はスキーマ上は存在するが、アプリケーションコードから未参照であることを確認した。パスワード変更時・権限変更時の全端末セッション即時失効はこれらの版数比較を用いる想定のままだが、実装は未着手である。

## Discussion Notes (2026-08-31)
- `POST /api/auth/password-reset/confirm` のユーザー特定方式を「トークン逆引き＋SHA-256化」で確定した（Decision 9.1）。
- 検討した代替案（email をリクエストボディで受け取る方式、email をリセット URL にクエリパラメータとして埋め込む方式）は、いずれもトークン単体漏えい時に email も同時に漏れるリスクがあり、ADR 0010 の「リセット URL はトークンのみをパスパラメータに埋め込む」方針とも整合しないため不採用とした。
- `password_reset_token_hash` のハッシュ化アルゴリズムを `bcrypt` から SHA-256（決定的ハッシュ）に変更し、`WHERE password_reset_token_hash = $1` による O(1) 検索を可能にした。トークンは 256bit の暗号学的乱数のため、決定的ハッシュでもブルートフォース・レインボーテーブル攻撃は非現実的と判断した。

## Design Open Questions
- [x] MVP では認証方式そのものは抽象化せず、将来移行に備えて「現在ユーザー解決」と「認可判定」の境界のみを抽象化する方針で確定する
- [x] ユーザー登録時のメール認証は MVP では任意とし、将来的に必須化する方針で確定する
- [x] パスワードリセットの実装方式（メール送信、トークン有効期限、再発行ポリシー）を決める（リセットトークンはリフレッシュトークンとして扱わない前提）
- [x] セッションの有効期限、更新ポリシー、失効条件（無操作、パスワード変更、権限変更）を決める（AT 15分絶対期限・RT 7日・無操作延長なし・パスワード変更時/権限変更時は全端末即時失効で確定）
- [x] セッション更新方式を決める（短命アクセストークンと長寿リフレッシュトークンを採用し、長寿トークンを用いたローテーションでセッションを更新する方針で確定する）
- [x] CSRF 対策の実装レベルを、SameSite のみで十分とするか、トークンベースも併用するかで決める（SameSite のみは採用せず、CSRF トークンと Origin/Referer 検証を併用する方針で確定）
- [x] 既存データに owner_id をどう割り当てるか、また既存マインドマップの移行方針を決める（既存データは全削除し、owner_id は新規作成時に作成者へ設定する）
- [x] モバイルクライアント対応時に、Cookie ベース認証をそのまま使うか、Bearer トークン方式を導入するかを決める（モバイルクライアント対応を実際に着手する時点で改めて決定する。MVP では判断を保留し、ブラウザ向けセッションベース認証に集中する）
- [x] 将来の OAuth2/OIDC 移行時に、既存セッションユーザーと外部 IdP ユーザーをどのように統合するかを決める（OAuth2/OIDC 移行を実際に着手する時点で改めて決定する。MVP では判断を保留する）
- [x] AT/RT のクライアント側格納場所を決める（AT は HttpOnly Cookie に格納し、XSS によるトークン窃取を防ぐ。CSRF 対策は Decision 7 のトークンベース方式で対処する）
- [x] アカウントロックアウトの解除ポリシーを決める（ロックアウトから 15 分経過後に自動解除する）
- [ ] メール送信基盤の選定（SMTP/SendGrid/SES 等）とローカル開発環境での代替手段を決める（主要機能の実装後に検討する）
- [x] 同一ユーザーの同時セッション数の上限を決める（上限は 5 セッションとし、超過時は最も古いセッションを自動失効させる）

## References
- docs/webapi-design.md
- docs/openapi.yaml
- src/presentation/mindmap_router.ts
- src/presentation/node_router.ts
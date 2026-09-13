# ADR 0010: パスワードリセットのメール配信方式を選定する

- Status: Proposed
- Date: 2026-08-29

## Context

- ADR 0005 でパスワードリセットのトークン設計（有効期限30分、再発行時の失効、検証失敗5回での失効、レート制限）は決定済みである。
- ただし、リセットリンクを実際にユーザーへ届ける「メール配信」手段は未選定である。
- 開発チームはメール配信技術（SMTP、送信ドメイン認証、到達率管理）に不慣れである。
- MVP のため、運用負荷とコストを抑えつつ、迷惑メール判定によるリンク未達を避けたい。
- 独自 SMTP サーバーの運用は、DNS レピュテーション管理や到達率維持のコストが高く、MVP の規模には見合わない。

## Decision Drivers

- 実装コストが低く、SMTP の詳細知識がなくても導入できること。
- 本番環境での到達率（迷惑メール判定の回避）が高いこと。
- 開発環境では実メール送信を行わず、動作確認を安全かつ簡単に行えること。
- 将来的な配信手段の切り替え（プロバイダ変更）が容易な構成であること。
- 個人開発・小規模チーム想定のコスト感に見合うこと。

## Options Considered

### A. トランザクションメールAPIサービス（SaaS）
例: Resend, SendGrid, AWS SES, Mailgun
- SDK/API 呼び出しのみで送信でき、SMTP の生の知識は不要。
- ドメイン認証（SPF/DKIM）はダッシュボードの指示に従うだけで設定できる。
- 到達率・迷惑メール対策・バウンス処理はサービス側が担う。
- 無料枠、または従量課金で低コストに始められる。

### B. Nodemailer + 汎用SMTP（Gmail等の個人アカウント）
- `nodemailer` ライブラリで直接SMTP送信する。
- 導入は容易だが、Gmail等は送信数上限や規約リスクがあり、本番運用には不向き。
- 到達率・迷惑メール判定の管理が困難。

### C. セルフホストSMTPサーバー
- 自前でメールサーバーを構築・運用する。
- DNSレピュテーション維持、到達率管理、迷惑メール対策の継続運用コストが高い。
- MVP規模のプロダクトには過剰な運用負荷となる。

## Decision

1. 本番環境の配信手段として、トランザクションメールAPIサービス（案A）を採用する。
   - 具体的なプロバイダ（Resend / AWS SES 等）は、既存インフラ（AWS利用有無）とコスト条件を踏まえて別途確定する。
   - 送信元ドメインには SPF / DKIM を設定し、DMARC も可能な範囲で設定する。
2. 開発・テスト環境では実メール送信を行わない。
   - メール送信処理はインターフェースで抽象化し、環境ごとに実装を差し替える。
   - 開発環境では、MailDev（ローカルSMTPキャッチャー、docker-compose管理）宛にSMTP経由で実送信し、Web UI（`http://localhost:1080`）でメール内容を確認する。
3. メール送信の抽象化インターフェースを設ける。
   ```ts
   interface MailSender {
     sendPasswordResetEmail(to: string, resetUrl: string): Promise<void>;
   }
   ```
   - 本番実装（例: `ResendMailSender`）と開発実装（`SmtpMailSender`、MailDev宛）をDIで切り替える。
   - `MailSender` はURLを受け取って送信するだけの責務に留める（URL構築は行わない）。
4. リセットURLの構築は呼び出し側（router/サービス層）が担い、環境ごとのフロントエンドドメインは環境変数 `FRONTEND_BASE_URL` から取得する。
   - `resetUrl = `${process.env.FRONTEND_BASE_URL}/password-reset/${token}`` のように、トークンはパスパラメータとして埋め込む。
   - 命名は既存の環境変数（`DATABASE_URL` 等の `<対象>_URL` 形式）に揃え、`FRONTEND_BASE_URL` とする。
   - `MailSender` 実装自体には環境差分を持たせず、「送信先を実メールにするかコンソール出力にするか」の切り替えのみを担当させる。
5. メール送信の成否は、リセット要求APIのレスポンスに反映させない。
   - `POST /api/auth/password-reset/request` は、メールアドレスの存在有無や送信成否に関わらず常に同一の200レスポンスを返す（メールアドレス列挙攻撃対策）。
   - 送信失敗はサーバー側ログにのみ記録し、ユーザーへは通知しない。
6. 開発環境では、メール/コンソール通知に加えてレスポンスに `devResetUrl` を含め、フロントから直接リセットページへ遷移できるようにする。
   - `NODE_ENV !== 'production'` の場合のみ `{ devResetUrl: resetUrl }` をレスポンスボディに追加する。本番では絶対に付与しない。
   - 付与条件はサーバー側の環境変数のみで判定し、クエリパラメータ等クライアント制御可能な入力では切り替えない。
   - 200レスポンスの基本構造（成功時は常に200）は本番・開発で変えず、`devResetUrl` は追加フィールドとして扱う（列挙攻撃対策の「同一レスポンス」原則を維持）。
   - フロント側は `devResetUrl` が存在する場合のみ `location.href` 等で遷移する（本番では当該フィールドが無いため分岐は発火しない）。
7. APIキー等の機密情報は環境変数で管理し、リポジトリにコミットしない。

## Consequences

### Positive
- SMTPの詳細知識がなくても、SDK呼び出しレベルでメール送信を実装できる。
- 到達率・迷惑メール対策をサービス側に委譲でき、運用負荷を抑えられる。
- 開発環境では実送信を行わないため、誤送信リスクや外部依存なしに開発を進められる。
- インターフェースで抽象化するため、将来のプロバイダ変更が容易。

### Negative
- 外部SaaSへの依存が発生し、障害時は自前で代替手段を用意できない。
- APIキー管理など、最小限の運用管理コストが発生する。
- ドメイン認証（SPF/DKIM）の設定にはDNS管理者権限が必要。

## Security Considerations

- メールアドレス列挙を防ぐため、リセット要求APIは宛先の存在有無に関わらず同一レスポンスを返す。
- 送信元ドメインのなりすまし防止のため、SPF/DKIM/DMARCを設定する。
- APIキーは環境変数管理とし、ログに出力しない。
- リセットURLトークン自体の設計（有効期限・失効条件）はADR 0005に従う。
- `devResetUrl` はサーバー側の `NODE_ENV` 判定のみで付与し、リクエスト由来のフラグでは制御しない（本番での誤付与・悪用防止）。

## Rollout Plan

1. `.env` に `FRONTEND_BASE_URL`（開発時は `http://localhost:5173`）を追加する。
2. 開発環境向けに `SmtpMailSender`（MailDev宛にnodemailerでSMTP送信）を実装し、リセット機能全体を先に完成させる。router側で `FRONTEND_BASE_URL` と `/password-reset/:token` からリセットURLを組み立てる。
3. `authRouter` の `/api/auth/password-reset/request` に、`NODE_ENV !== 'production'` 時のみ `devResetUrl` をレスポンスへ追加する分岐を実装する。フロント側は `devResetUrl` があれば遷移する処理を追加する。
4. 本番用プロバイダを1つ選定し、アカウント作成・送信元ドメインのDNS認証設定を行う。
5. `MailSender` の本番実装を追加し、環境変数でプロバイダを切り替え可能にする。`FRONTEND_BASE_URL` を本番ドメインに変更するのみでリンクの向き先を切り替える。
6. ステージング環境で実メール送信を確認し、`NODE_ENV=production` 時に `devResetUrl` が一切含まれないことを確認する。
7. 本番反映する。

## Verification Checklist

- [x] 存在しないメールアドレスでリクエストしても200かつ同一レスポンス文言になるか。
- [ ] 開発環境で実メール送信は行わず、MailDevのWeb UI（`http://localhost:1080`）でリセットURLを確認できるか。
- [ ] 開発環境で出力されるリセットURLが `http://localhost:5173/password-reset/<token>` の形式（パスパラメータ）になっているか。
- [ ] `FRONTEND_BASE_URL` 未設定時に安全にフェイルする（起動時エラー等）か。
- [ ] 本番で送信元ドメインがSPF/DKIM認証済みであるか（メールヘッダで確認）。
- [ ] APIキーがリポジトリ・ログに露出していないか。
- [ ] メール送信失敗時もAPIレスポンスが一貫して200であるか。
- [ ] 開発環境でレスポンスに `devResetUrl` が含まれ、フロントから遷移できるか。
- [ ] `NODE_ENV=production` 時にレスポンスへ `devResetUrl` が一切含まれないか。
- [ ] `devResetUrl` の付与がクエリパラメータやヘッダー等クライアント制御可能な入力に依存していないか。

## Open Questions

- 本番の配信プロバイダ（Resend / AWS SES / Mailgun等）の最終選定基準（既存AWS利用有無、コスト上限）。
- 独自送信ドメイン（例: `noreply@yourdomain.com`）を用意するか、DNS管理者権限の有無。
- バウンス検知等のWebhook連携を将来導入するか。
- `/password-reset/:token` のフロントエンドルーティング実装（Vanilla TS + Vite側のルーター）は別途対応が必要。

## References

- docs/adr/0005-authentication-architecture.md
- docs/adr/0007-authentication-data-retention.md

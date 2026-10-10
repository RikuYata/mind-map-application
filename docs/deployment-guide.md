# 本番デプロイ手順書

## 1. 対象構成

本書は次の構成で本アプリケーションをデプロイする手順を示す。

```text
利用者
  |
  | HTTPS :443
  v
Nginx（EC2）
  |
  | http://127.0.0.1:3000
  v
Express + TypeScript（EC2 / systemd）
  |
  +--> Amazon Aurora PostgreSQL :5432
  |
  +--> Amazon SES
```

- Webサーバー: EC2上のNginx
- アプリケーションサーバー: EC2上のNode.js / Express
- データベース: Amazon Aurora PostgreSQL
- メール: Amazon SES
- TLS証明書: Let's Encrypt
- アプリケーションの待受ポート: `3000`
- ヘルスチェック: `GET /health`

Node.jsアプリケーションは外部公開せず、Nginxからのlocalhost接続だけを許可する。

## 2. 本番投入前の停止条件
以下が未完了の場合は、本番公開を開始しない。

- [x] 本番ドメインが決まっている
- [x] AWSリージョンが決まっている
- [x] アプリケーションの本番ビルドが成功する
- [x] 本番ドメインを認証の許可Originへ反映している
- [x] CORSを本番ドメインに限定している
- [x] SESの送信元ドメインが検証済みである
- [x] SESがSandboxの場合、テスト送信先を検証済みにしている
- [x] 本番メール送信処理がSESに対応している
- [x] Auroraのバックアップと復元方法を確認している
- [x] `db/init/01_schema.sql` を既存データベースへ不用意に実行しないことを確認している
- [x] Auroraの作成方法、ec2との連携方法を確認している
    .envのDB_HOSTをauroraのURIに変更する

### 現在の実装に関する注意

現時点の `src/dataaccess/resend_mail_sender.ts` はメールAPIを呼び出さず、ログを出力するだけである。また、`src/presentation/auth_router.ts` の許可Originにはlocalhostだけが設定されている。そのため、SESメール送信と本番ドメインでの認証フローは、必要な実装変更が完了するまで検証合格にしてはいけない。

## 3. 事前に決める値

| 項目                 | 設定例                 | 実際の値                    |
| -------------------- | ---------------------- | --------------------------- |
| AWSリージョン        | `ap-northeast-1`       | `ap-northeast-1`            |
| 本番ドメイン         | `example.com`          | chikaiteijin.tokyo          |
| EC2ホスト名          | `app.example.com`      | mind-map.chikaiteijin.tokyo |
| 送信元メールアドレス | `no-reply@example.com` | `no-reply@example.com`      |
| Aurora DB名          | `mindmap`              | `mindmap`                   |
| Aurora DBユーザー    | `mindmap_app`          | `mindmap_app`               |
| SES Sandbox          | `解除済み / 未解除`    | 未解除                      |

以下では、値を次のプレースホルダーで表す。

- `<REGION>`: AWSリージョン
- `<DOMAIN>`: 本番ドメイン
- `<DB_ENDPOINT>`: AuroraのWriterエンドポイント
- `<DB_NAME>`: Auroraのデータベース名
- `<DB_USER>`: アプリケーション用DBユーザー
- `<DB_PASSWORD>`: DBパスワード

## 4. **AWSネットワークとIAM**

### 4.1 VPCとサブネット

1. 本番用VPCを作成する。
2. EC2用の公開サブネットを作成する。
3. Aurora用の非公開サブネットを、異なるAvailability Zoneに2つ以上作成する。
4. Aurora用のDB subnet groupを作成する。
5. EC2からAuroraへ接続できるルートを設定する。
6. AuroraをPublic accessなしで作成する。

Auroraをインターネットから直接接続できる状態にしない。

### 4.2 Security Group

#### EC2用Security Group

| 通信    | ポート | 送信元                    |
| ------- | -----: | ------------------------- |
| SSH     |     22 | 管理者の固定IPのみ        |
| HTTP    |     80 | `0.0.0.0/0`               |
| HTTPS   |    443 | `0.0.0.0/0`               |
| Node.js |   3000 | 許可しない。localhostのみ |

#### Aurora用Security Group

| 通信       | ポート | 送信元                  |
| ---------- | -----: | ----------------------- |
| PostgreSQL |   5432 | EC2用Security Groupのみ |

SSHを `0.0.0.0/0` に公開しない。Auroraの5432もインターネットへ公開しない。

### 4.3 IAM

AWSリソースの作成・設定には、IAMユーザーの長期アクセスキーではなくIAM Identity Centerからサインインして作業する。EC2上のアプリケーションがAWSサービスへアクセスするためのIAMロールとは用途が異なる。

#### 管理者のIdentity Center設定と利用

1. AWS Organizationsを利用している場合は管理アカウントから、利用していない場合はAWSアカウントからIAM Identity Centerを有効化する。初期有効化など必要な場合を除き、ルートユーザーを日常の作業に使わない。
2. Identity Centerのユーザーまたはグループを作成する。利用者の追加・削除を管理しやすくするため、可能ならグループで権限を割り当てる。
3. EC2・VPC・RDS/Aurora・SESの作成と設定に必要な権限を含むPermission Setを作成し、対象AWSアカウントと作業者（またはグループ）に割り当てる。IAMロールの作成・割り当ても行う場合は、必要なIAM操作と対象ロールに限定した `iam:PassRole` を含める。広い権限が必要な初期構築では、MFAを有効にし、作業者を限定した一時的な管理者権限を使い、構築後に最小権限へ見直す。
4. AWS access portalからIdentity Centerのユーザーでサインインし、対象アカウントとPermission Setを選択してAWSマネジメントコンソールを開く。
5. 以後のリソース作成・設定はこのセッションで行う。作業後はサインアウトし、不要になった広い権限の割り当てを削除または縮小する。

Identity Centerが利用できない場合に限ってIAMユーザーを検討し、その場合もMFAを必須にしてアクセスキーの常用を避ける。

#### EC2アプリケーション用ロール

EC2にはインスタンスプロファイル経由で専用IAMロールを付与する。このアプリケーションではSES APIからメールを送信するため、SES送信元IDと利用リージョンに限定した `ses:SendEmail` を許可する。Systems ManagerやSecrets Managerなどを使う場合に限り、それぞれ必要な操作と対象リソースに限定した権限を追加する。

管理者の認証情報や長期アクセスキーをEC2上に保存しない。

## 5. Aurora PostgreSQLの構築

### 5.1 Aurora作成

1. Amazon RDSでAurora PostgreSQLを選択する。
2. 本番用DBクラスターを作成する。
3. DB subnet groupにAurora用の非公開サブネットを指定する。
4. Aurora用Security Groupを指定する。
5. Public accessを無効にする。
6. 自動バックアップ、保持期間、暗号化を設定する。
7. DB名、管理ユーザー、管理パスワードを安全に保管する。
8. Writerエンドポイントを控える。

アプリケーション専用ユーザーを作成し、日常の接続に管理ユーザーを使わない。

### 5.2 接続文字列

EC2上の環境変数には、次の形式で設定する。パスワードにURL予約文字が含まれる場合はURLエンコードする。

```text
postgresql://<DB_USER>:<DB_PASSWORD>@<DB_ENDPOINT>:5432/<DB_NAME>?sslmode=require
```

このアプリケーションは `src/dataaccess/connection.ts` で `DATABASE_URL` を読み込む。

### 5.3 初期スキーマ適用

`db/init/01_schema.sql` は初期構築用のSQLであり、実行時に既存の `users`、`sessions`、`access_tokens`、`refresh_tokens`、`mind_maps`、`nodes` を削除する。既存データがある環境へそのまま実行してはいけない。

EC2からAuroraへ接続できることを確認してから、初回だけ実行する。

```bash
psql "$DATABASE_URL" -c 'SELECT version();'
psql "$DATABASE_URL" -f db/init/01_schema.sql
psql "$DATABASE_URL" -c '\dt'
```

接続確認後、少なくとも次を確認する。

```bash
psql "$DATABASE_URL" -c "SELECT current_database(), current_user;"
psql "$DATABASE_URL" -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
```

継続デプロイでスキーマを変更する場合は、この初期化SQLを再実行せず、番号付きマイグレーションを別途用意する。

## 6. EC2の構築

以下はAmazon Linux 2023またはUbuntuを使用する手順である。OSごとのコマンドを選択し、以降のsystemd/Nginx設定は共通で使用する。

### 6.1 インスタンス作成

1. Amazon Linux 2023またはUbuntuのEC2を作成する。
2. EC2用Security Groupを指定する。
3. Elastic IPまたは固定DNSを用意する。
4. SSH鍵を安全に保管する。
5. OSを更新し、アプリケーションで使用するパッケージを導入する。

Amazon Linux 2023の場合:
```bash
sudo dnf update -y
sudo dnf install -y git nginx postgresql15
```

Ubuntuの場合:
```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y ca-certificates curl git nginx postgresql-client
```

Node.jsはプロジェクトの要件を満たすLTS版を導入する。Ubuntu標準リポジトリのNode.jsが要件を満たさない場合は、Node.js公式が案内する方法でLTS版を導入する。NodeSourceを利用する場合の例:

```bash
curl -fsSL https://deb.nodesource.com/setup_lts.x -o /tmp/nodesource_setup.sh
sudo -E bash /tmp/nodesource_setup.sh
sudo apt install -y nodejs
rm /tmp/nodesource_setup.sh
```

導入後、Node.js/npmのバージョンを記録する。

```bash
node --version
npm --version
```

### 6.2 アプリケーション配置

専用ユーザーでアプリケーションを実行する。

Amazon Linux 2023の場合:
```bash
sudo useradd --system --home-dir /opt/mind-map-application --shell /sbin/nologin mindmap
```

Ubuntuの場合:
```bash
sudo adduser --system --group --home /opt/mind-map-application --shell /usr/sbin/nologin mindmap
```

どちらのOSでも、続けてアプリケーションを配置する。

```bash
sudo mkdir -p /opt/mind-map-application
sudo chown mindmap:mindmap /opt/mind-map-application
sudo -u mindmap git clone <REPOSITORY_URL> /opt/mind-map-application
cd /opt/mind-map-application
```

リリースするコミットまたはタグを明示的にチェックアウトする。

```bash
git checkout <RELEASE_COMMIT_OR_TAG>
npm ci
npm run build
npm run build:client
```

次のファイル・ディレクトリが生成されることを確認する。

- `dist/index.js`
- `dist-frontend/index.html`
- `dist-frontend/assets/`

## 7. 本番環境変数

`/etc/mind-map-application/production.env` を作成し、root所有・権限600にする。

```bash
sudo install -d -o root -g root -m 700 /etc/mind-map-application
sudo touch /etc/mind-map-application/production.env
sudo chown root:root /etc/mind-map-application/production.env
sudo chmod 600 /etc/mind-map-application/production.env
sudoedit /etc/mind-map-application/production.env
```

設定例:

```dotenv
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://<DB_USER>:<DB_PASSWORD>@<DB_ENDPOINT>:5432/<DB_NAME>?sslmode=require
FRONTEND_BASE_URL=https://<DOMAIN>
```

SES実装で採用する接続方式に応じた設定値は、実装仕様が確定してから追加する。APIキーやSMTPパスワードをGit、シェル履歴、アプリケーションログへ出力しない。

運用上はAWS Systems Manager Parameter StoreまたはSecrets Managerへの移行を推奨する。環境変数ファイルを使う場合も、バックアップ・権限管理・ローテーション手順を別途定める。

## 8. systemdでアプリケーションを起動

`/etc/systemd/system/mind-map-application.service` を作成する。

```ini
[Unit]
Description=Mind Map Application
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=mindmap
Group=mindmap
WorkingDirectory=/opt/mind-map-application
EnvironmentFile=/etc/mind-map-application/production.env
ExecStart=/usr/bin/npm start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Node.js/npmの実際のパスが異なる場合は、`ExecStart` を修正する。

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now mind-map-application
sudo systemctl status mind-map-application
curl --fail http://127.0.0.1:3000/health
sudo journalctl -u mind-map-application -n 100 --no-pager
```

`/health` が次の形式を返すことを確認する。

```json
{"status":"ok"}
```

Node.jsの3000番ポートをSecurity Groupで公開していないことも確認する。

## 9. DNSとNginx

### 9.1 DNS

DNS管理サービスで、`<DOMAIN>` のAレコードをEC2のElastic IPへ向ける。AAAAレコードを設定する場合は、IPv6側のSecurity GroupとNginx設定も確認する。

```bash
dig +short <DOMAIN>
```

### 9.2 Nginx

`/etc/nginx/conf.d/mind-map-application.conf` を作成する。

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name <DOMAIN>;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

設定を検証して反映する。

```bash
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
curl --fail -H 'Host: <DOMAIN>' http://127.0.0.1/health
```

NginxはAPIと静的ファイルをExpressへ転送する。Expressの `src/index.ts` が `dist-frontend` を配信し、`/` を `/mind-maps` へリダイレクトするため、Nginx側でSPA用の独自フォールバックを追加しない。

## 10. HTTPS

Certbotを導入し、Nginx用の証明書を取得する。

Amazon Linux 2023の場合:
```bash
sudo dnf install -y certbot python3-certbot-nginx
```

Ubuntuの場合:
```bash
sudo apt update
sudo apt install -y certbot python3-certbot-nginx
```

導入後、どちらのOSでも証明書を取得する。

```bash
sudo certbot --nginx -d <DOMAIN>
sudo nginx -t
sudo systemctl reload nginx
```

次を確認する。

```bash
curl -I http://<DOMAIN>
curl -I https://<DOMAIN>
sudo certbot renew --dry-run
```

HTTPからHTTPSへリダイレクトされ、証明書の自動更新が成功することを確認する。HTTPS化後はCookieのSecure属性、Origin/Referer検証、CSRFトークン送信が本番URLで機能することを確認する。

## 11. SES設定

### 11.1 送信元ドメイン

1. 使用するSESリージョンを決定する。
2. SESで送信元ドメインを登録する。
3. SESが提示するDKIM用DNSレコードをDNSへ追加する。
4. SPFを設定する。
5. 可能であればDMARCも設定する。
6. SESコンソールでドメイン検証済みになることを確認する。
7. `no-reply@<DOMAIN>` などの送信元アドレスを決定する。

SESのリージョンとアプリケーションの設定値を一致させる。Sandbox中は検証済みアドレスにしか送信できないため、外部利用者への本番送信前にProduction accessを申請する。

### 11.2 アプリケーション連携

現在の本番メール実装はSESではない。以下を完了するまで、SES設定だけを行ってもパスワードリセットメールは送信できない。

- SES APIまたはSES SMTPの採用を決定する
- `MailSender` の本番実装をSES対応にする
- IAMまたはSMTP認証情報を最小権限で設定する
- 送信元アドレスとリージョンを環境変数で設定する
- メール本文のリセットURLが `FRONTEND_BASE_URL` と一致することを確認する
- APIレスポンスにリセットURLやトークンを含めないことを確認する

Resend用のAPIキーをSES用の設定値として流用しない。

## 12. 初回デプロイ後の確認

### 12.1 インフラ

- [ ] Auroraは外部から到達できない
- [ ] Auroraの5432はEC2のSecurity Groupからだけ許可されている
- [ ] EC2の22は管理元IPだけに制限されている
- [ ] 3000番ポートは外部公開されていない
- [ ] HTTPはHTTPSへリダイレクトされる
- [ ] Let's Encryptの更新テストが成功する

### 12.2 アプリケーション

```bash
curl --fail https://<DOMAIN>/health
curl -I https://<DOMAIN>/
curl -I https://<DOMAIN>/mind-maps
```

ブラウザで次を確認する。

- [ ] `/` が `/mind-maps` へ遷移する
- [ ] 静的ファイルが読み込まれる
- [ ] 未認証時にログイン画面へ遷移する
- [ ] 登録、ログイン、ログアウトが動作する
- [ ] Cookieに `Secure`、`HttpOnly`、`SameSite` が設定される
- [ ] CSRFトークン検証が動作する
- [ ] マインドマップの作成、表示、編集、削除が動作する
- [ ] データがAuroraへ保存される
- [ ] 不正なOriginが拒否される

### 12.3 メール

- [ ] SESのドメイン検証が完了している
- [ ] SPF/DKIMが有効である
- [ ] SES Sandboxの状態を確認した
- [ ] テスト用パスワードリセットメールが到達する
- [ ] リセットURLが本番ドメインを向いている
- [ ] APIレスポンスにトークンが含まれない
- [ ] バウンス・苦情の監視方法を確認した

### 12.4 ログ

```bash
sudo journalctl -u mind-map-application -f
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

アクセストークン、リフレッシュトークン、CSRFトークン、DBパスワード、SES認証情報がログに出力されていないことを確認する。

## 13. 更新手順

1. Auroraのバックアップ状態を確認する。
2. 現在のコミットと稼働状態を記録する。
3. アプリケーションを停止するか、サービスの切替方式を決める。
4. 新しいコミットを取得する。
5. 依存関係をインストールする。
6. バックエンドとフロントエンドをビルドする。
7. 必要なDBマイグレーションを、バックアップ確認後に実行する。
8. systemdを再起動する。
9. `/health` と主要画面を確認する。
10. エラーがないことを確認してリリース完了とする。

```bash
cd /opt/mind-map-application
git fetch --tags
git checkout <NEW_RELEASE_COMMIT_OR_TAG>
npm ci
npm run build
npm run build:client
sudo systemctl restart mind-map-application
sudo systemctl status mind-map-application
curl --fail http://127.0.0.1:3000/health
```

## 14. ロールバック手順

アプリケーション不具合の場合は、直前の正常なコミットへ戻して再ビルドする。

```bash
cd /opt/mind-map-application
git checkout <PREVIOUS_RELEASE_COMMIT_OR_TAG>
npm ci
npm run build
npm run build:client
sudo systemctl restart mind-map-application
curl --fail http://127.0.0.1:3000/health
```

DBスキーマ変更を伴うリリースは、アプリケーションだけを戻しても復旧できない場合がある。破壊的変更を避け、バックアップからの復元手順を事前に検証する。

## 15. 継続運用

- Auroraの自動バックアップ、保持期間、スナップショットを定期確認する
- AuroraのCPU、接続数、ストレージ、レイテンシーを監視する
- EC2のディスク使用量、メモリ、CPUを監視する
- systemdとNginxのログをローテーションする
- OS、Node.js、npm依存パッケージを定期更新する
- Let's Encryptの自動更新を監視する
- SESの送信数、バウンス、苦情を監視する
- DBパスワード、メール認証情報、SSH鍵を定期的にローテーションする
- 本番環境の環境変数ファイルをGitへ追加しない
- `db/init/01_schema.sql` を継続デプロイで再実行しない

## 16. 参照資料

- [README.md](../README.md)
- [技術スタック](technology-stack.md)
- [Web API設計](webapi-design.md)
- [画面URLとエンドポイント設計](page-url-and-endpoint-design.md)
- [認証アーキテクチャ](adr/0005-authentication-architecture.md)
- [メール配信方式](adr/0010-password-reset-email-delivery.md)
- [DB初期スキーマ](../db/init/01_schema.sql)

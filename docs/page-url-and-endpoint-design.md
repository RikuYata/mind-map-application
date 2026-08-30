# 画面URL設計（MVP）

## 1. 目的
マインドマップ一覧機能（LP）を中心に、画面URL設計を明確にする。

- 画面URL: ユーザーがブラウザで開くページ

## 2. スコープ
対象は以下のMVP機能。

- 認証
- 一覧表示
- 一覧から既存マインドマップを開く
- 新規マインドマップ作成

## 3. 設計方針
- 画面URLとAPI URLを分離する（/mind-maps と /api/mind-maps を混在させない）
- URLは将来の検索・ページング拡張に耐える形にする
- 未認証ユーザーはログイン画面へ誘導し、認証済みユーザーだけがマインドマップ画面にアクセスできるようにする
- 認証成功後は一覧画面へ戻り、登録成功後はログイン画面ではなく一覧画面へ遷移させる

## 4. 画面URL設計
| 用途                   | URL                     | 備考                                        |
| ---------------------- | ----------------------- | ------------------------------------------- |
| ルートアクセス         | /                       | /mind-maps へリダイレクト                   |
| ログインページ         | /login                  | セッション開始の入口                        |
| 会員登録ページ         | /register               | ユーザー登録フォーム                        |
| パスワードリセット要求 | /password-reset         | メールアドレス入力、要求API呼び出し画面     |
| パスワードリセット実行 | /password-reset/confirm | クエリ `?token=` を保持し、新パスワード入力 |
| 一覧ページ（LP）       | /mind-maps              | 検索・一覧表示・新規作成導線                |
| 編集ページ             | /mind-maps/:mindMapsId  | 既存マップの編集画面                        |

補足:
- MVPでは /mind-maps/new は必須ではない。
- 将来、作成前に入力ステップを設ける場合に /mind-maps/new を追加可能。
- 未認証状態で /mind-maps または /mind-maps/:mindMapsId にアクセスした場合は /login へ誘導する。
- 会員登録後は /login へ遷移し、ログイン成功後に /mind-maps へ遷移する。
- /login 画面に「パスワードをお忘れですか」等の導線を設け、/password-reset へ遷移させる。
- パスワードリセットメール本文には `/password-reset/confirm?token=<resetToken>` の絶対URLを記載する（ADR 0010）。
- /password-reset/confirm はトークンをURLクエリで受け取るが、DBにはトークンのハッシュのみ保存し、平文はURL経由でのみ伝播させる（ADR 0005 Decision 9 と同じ方針）。
- /password-reset と /password-reset/confirm は未認証（ログイン前）でもアクセス可能とする。認証済みユーザーがアクセスした場合の扱いはMVPでは制限しない。
- リセット成功後は /login へ遷移し、既存の全セッションは失効済みである前提でログインを促す。
- トークンが不正・期限切れ・失効済みの場合、/password-reset/confirm はエラー表示のみ行い、再度 /password-reset から要求させる（トークンの有効性に関する詳細理由は画面に出さない）。

## 5. 新規作成導線の設計判断
### 結論
一覧画面で「新規作成」クリック時に POST /api/mind-maps を実行し、成功後に /mind-maps/:mindMapsId へ遷移する。

### 理由
- /api/mind-maps は画面URLではなくAPIであるため、画面遷移先にしない
- 編集ページURLには mindMapsId が必要であり、通常はPOST成功後に確定する
- 実装が最小で、MVPに適したフローになる

## 6. 画面遷移フロー（MVP）
```mermaid
flowchart LR
  A["/ (ルート)"] -->|redirect| B["/mind-maps (一覧)"]
  B -->|未認証| E["/login"]
  E -->|登録| F["/register"]
  E -->|パスワードを忘れた| G["/password-reset"]
  G -->|要求API成功| E
  G -->|メール内リンク| H["/password-reset/confirm?token=..."]
  H -->|確定API成功| E
  E -->|ログイン成功| B
  B -->|一覧項目クリック| C["/mind-maps/:mindMapsId (編集)"]
  B -->|新規作成ボタンクリック| D["POST /api/mind-maps"]
  D -->|201 Created + id| C
```

## 7. API仕様の参照先
APIエンドポイントの詳細は本書では管理しない。以下を正本として参照する。

- [docs/openapi.yaml](docs/openapi.yaml)
- [docs/webapi-design.md](docs/webapi-design.md)

運用ルール:
- APIのリクエスト/レスポンス、パラメータ、ステータスコードは [docs/openapi.yaml](docs/openapi.yaml) のみ更新する。
- 本書には API 名の概要と画面遷移上の利用意図だけを記載する。
- 認証エンドポイントと保護対象APIのステータスコードは [docs/openapi.yaml](docs/openapi.yaml) で明示する。
- 保護対象APIは認証済みセッション Cookie を前提とし、状態変更系には CSRF 対策を適用する。

## 8. 実装反映チェック項目
- サーバ側で / から /mind-maps への導線を用意する
- 未認証時に /mind-maps /mind-maps/:mindMapsId へのアクセスを /login へ誘導する
- SPA配信対象に /mind-maps を含める
- 一覧画面の新規作成ボタンは API URL へ遷移せず、POST実行後に編集URLへ遷移する
- SPA配信対象に /password-reset と /password-reset/confirm を含める
- /login に /password-reset への導線を設ける
- パスワードリセットメール本文のURLは /password-reset/confirm?token=<resetToken> の絶対URL形式にする
- /password-reset/confirm はクエリの token をそのまま POST /api/auth/password-reset/confirm のボディへ渡す
- リセット確定成功後は /login へ遷移させる
- API仕様変更時は [docs/openapi.yaml](docs/openapi.yaml) を更新し、本書は必要最小限の導線説明のみ見直す

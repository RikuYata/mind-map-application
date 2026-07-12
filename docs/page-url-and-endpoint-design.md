# 画面URL設計（MVP）

## 1. 目的
マインドマップ一覧機能（LP）を中心に、画面URL設計を明確にする。

- 画面URL: ユーザーがブラウザで開くページ

## 2. スコープ
対象は以下のMVP機能。

- 一覧表示
- 一覧から既存マインドマップを開く
- 新規マインドマップ作成

## 3. 設計方針
- 画面URLとAPI URLを分離する（/mind-maps と /api/mind-maps を混在させない）
- URLは将来の検索・ページング拡張に耐える形にする

## 4. 画面URL設計
| 用途             | URL                    | 備考                         |
| ---------------- | ---------------------- | ---------------------------- |
| ルートアクセス   | /                      | /mind-maps へリダイレクト    |
| 一覧ページ（LP） | /mind-maps             | 検索・一覧表示・新規作成導線 |
| 編集ページ       | /mind-maps/:mindMapsId | 既存マップの編集画面         |

補足:
- MVPでは /mind-maps/new は必須ではない。
- 将来、作成前に入力ステップを設ける場合に /mind-maps/new を追加可能。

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

## 8. 実装反映チェック項目
- サーバ側で / から /mind-maps への導線を用意する
- SPA配信対象に /mind-maps を含める
- 一覧画面の新規作成ボタンは API URL へ遷移せず、POST実行後に編集URLへ遷移する
- API仕様変更時は [docs/openapi.yaml](docs/openapi.yaml) を更新し、本書は必要最小限の導線説明のみ見直す

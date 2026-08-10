## 認証 [MVP]
- 会員登録する
  POST /api/auth/register
- ログインする
  POST /api/auth/login
- ログアウトする
  POST /api/auth/logout
- パスワードリセット要求を送信する
  POST /api/auth/password-reset/request
- パスワードリセットを実行する
  POST /api/auth/password-reset/confirm
- セッションベース認証を採用する
  - 認証状態はサーバー側の sessions テーブルで管理する
  - ブラウザには session_id を HttpOnly / Secure / SameSite Cookie で保持する
  - 未認証ユーザーには 401 を返す（保護対象 API）
  - 認証済みでも所有者でない場合は 403 を返す
  - 対象リソースが存在しない場合は 404 を返す
  - 状態変更系の API では CSRF トークンと Origin / Referer 検証を併用する

## 認可モデル [MVP]
- すべての mind map / node API は owner_id ベースの認可を適用する
- mind_maps.owner_id を持たせ、本人以外のマップは操作できない
- ノード操作も対象マップの所有者に限定する
- 認証・認可の判定境界は、ユーザー解決とリソース所有者判定を分離して実装する

## マインドマップ作成・編集 [MVP]
- 新規マインドマップを作成する
  POST /api/mind-maps
- ノードを追加する
  POST /api/mind-maps/[id]/nodes
- ノードのテキストを編集する
  PATCH /api/mind-maps/[id]/nodes/[id]
- ノードを削除する（子ノードもすべて削除する）(ルートは削除不可)
  DELETE /api/mind-maps/[id]/nodes/[id]
- マインドマップのタイトルを編集する
  PATCH /api/mind-maps/[id]
- マインドマップを削除する
  DELETE /api/mind-maps/[id]
- 既存マインドマップを開いて編集する
  GET /api/mind-maps/[id]
  → 正規化メタデータ（マップ情報 + nodes 配列）を DB の形のまま JSON で返す（UI ライブラリ形式への変換はフロントのアダプターで行う）

## マインドマップ一覧 [MVP]
- 自分が作成したマインドマップの一覧を表示する
  GET /api/mind-maps
- 一覧から自分の既存マインドマップを開く
  GET /api/mind-maps/[id]

## マインドマップ閲覧 [将来]
- 他ユーザーの公開マインドマップを閲覧する

## マインドマップ作成（拡張） [将来]
- AI 等でマインドマップを自動生成する
- 複数人で同時編集する

## クイズ [将来]
- マインドマップをもとにクイズを作成する
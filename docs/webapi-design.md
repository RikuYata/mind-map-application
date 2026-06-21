## 認証 [将来]
- 会員登録する
- ログインする
- ログアウトする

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
- 一覧からマインドマップを開く
  GET /api/mind-maps/[id]


## マインドマップ閲覧 [将来]
- 他ユーザーの公開マインドマップを閲覧する
  
## マインドマップ作成（拡張） [将来]
- AI 等でマインドマップを自動生成する
- 複数人で同時編集する

## クイズ [将来]
- マインドマップをもとにクイズを作成する
## フロントエンド
### プログラミング言語
- HTML / CSS / JavaScript
### パッケージ
- mind-elixir（マインドマップ UI）
### フレームワーク
- 現状使用予定なし

## バックエンド
### ランタイム
- Node.js
### プログラミング言語
- JavaScript
### フレームワーク
- Express

## データベース
### DBMS
- PostgreSQL
### 考慮事項
- ユーザー、マインドマップ、内部データ構造、API（JSON）
### 方針
- ユーザー・マップメタデータ・ノード/エッジ/テキストは正規化テーブル
- API は JSON。MindElixir 形式との変換は API 層で行う
- theme 等の可変属性は JSONB カラム
# 認証・認可シーケンス図

セッションベース認証（[ADR 0005](adr/0005-authentication-architecture.md)）の処理の流れ。概要図は [README](../README.md)、概念図は [auth-conceptual-map.drawio](auth-conceptual-map.drawio) を参照。

```mermaid
sequenceDiagram
  actor B as ブラウザ
  participant A as Backend API<br/>(認証ミドルウェア)
  participant DB as PostgreSQL

  Note over B,DB: 1. ログイン
  B->>A: POST /api/auth/login
  A->>DB: users 照合（password_hash）
  A->>DB: sessions / トークン作成（SHA-256 ハッシュで保存）
  A-->>B: Set-Cookie: session_id, access_token, refresh_token (HttpOnly)<br/>+ csrf_token

  Note over B,DB: 2. 認証済み API アクセス
  B->>A: /api/mind-maps/... (Cookie + x-csrf-token)
  A->>A: Origin / Referer 検証 → 403
  A->>DB: セッション・トークン検証 → 401
  A->>A: CSRF 検証 → 403
  A->>DB: 所有者チェック（owner_id）
  A-->>B: 200 / 403（他人の所有）/ 404（不存在）

  Note over B,DB: 3. ログアウト
  B->>A: POST /api/auth/logout
  A->>DB: セッション失効
  A-->>B: Cookie 削除
```

# ADR 0008: 認証APIの例外処理とHTTPステータス設計

- Status: Accepted
- Date: 2026-08-23

## Context

- 認証関連の API は `users` / `sessions` / `access_tokens` / `refresh_tokens` を操作するため、SQL 実行時の例外を明示的に処理する必要がある。
- 既存の実装は、`try/catch/finally` を使う方針で進んでいるが、どの例外をどの HTTP ステータスへ変換するかが明文化されていない。
- 失敗時に PostgreSQL の内部情報、SQL 文、スタックトレース、制約違反の詳細をそのまま返すと、情報漏えいや攻撃に利用される可能性がある。
- 認証フローでは、入力検証エラー、認証失敗、権限不足、リソース不在、内部エラーを明確に区別しなければ、運用やデバッグが困難になる。

## Decision

1. すべての認証関連 DB クエリは `try/catch/finally` で扱う。
   - `finally` では `conn.end()` を必ず実行する。
   - `try` の中では、入力検証後に DB を呼び、`rowCount` と `rows` を確認する。
2. クライアントに返すエラーメッセージは、ユーザーに必要な情報に限定する。
   - `console.error()` などでサーバーログに詳細を残す。
   - 外部応答では、SQL 文、接続情報、スタックトレース、DB 詳細は返さない。
3. HTTP ステータスの判定を統一する。
   - `400 Bad Request`: リクエスト形式または入力値が不正
   - `401 Unauthorized`: 認証情報がない、無効、または照合失敗
   - `403 Forbidden`: 認証済みだが対象リソースへの権限がない
   - `404 Not Found`: 対象ユーザー・セッション・トークン・リソースが存在しない
   - `409 Conflict`: 重複した登録や競合状態
   - `423 Locked`: アカウントまたはセッションがロック中
   - `500 Internal Server Error`: 予期しないサーバー側例外
4. PostgreSQL の制約違反は、固有のエラーコードで分類して扱う。
   - `23505` (unique_violation): email 重複などの一意制約違反
   - それ以外の DB 例外は `500` に変換する
5. `rowCount === 0` は「存在しない」ケースとして明示的に扱う。
   - `users` で見つからない場合は `401`
   - `sessions` / `access_tokens` / `refresh_tokens` で見つからない場合は `401` または `404` に応じて分類
   - そのまま `undefined` を返さず、明確な失敗分岐を設ける
6. 認証ミドルウェアは `401` を返す誤差を許容しない。
   - `requireAuthSession` は Cookie 欠落時に `401`
   - `requireValidSession` は DB 照合失敗時に `401`
   - 例外が発生した場合も、内部情報は返さず `401` の固定メッセージでまとめる
7. ログアウトや失効処理では、失効に失敗したときの取り扱いを必要最小限に限定する。
   - DB 更新に失敗したら `500`
   - 失効済みのセッションや既に失効済みトークンを再度失効しようとした場合でも、`401` や `404` を安易に返さず、一貫して `204` または `200` に整理する方針を採る
   - `UPDATE ... WHERE ... AND revoked_at IS NULL` のような更新で対象 row が 0 件でも、これは「すでに失効済み」または「対象がなく既に終了済み」なので、認証失敗として扱わず成功とみなす
   - つまり、ログアウトは冪等であり、0 件更新の場合でも正常終了とする

## Consequences

### Positive
- 認証 API の失敗経路が統一され、レビューとデバッグがしやすくなる。
- DB の内部情報がクライアントに流出しにくくなる。
- HTTP ステータスの意味が明確になり、UI やテストの分岐が簡単になる。

### Negative
- 例外の分類を増やすことで、コードがやや冗長になる。
- 一部の失敗ケースで「どのステータスにするか」を設計で決める必要がある。

## Implementation Notes

### 標準パターン

```ts
let conn: Client | null = null;

try {
  conn = await ConnectToDatabase();

  const result = await conn.query('SELECT ...', [value]);

  if (result.rowCount === 0) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  // 成功時の処理
} catch (error: any) {
  if (error?.code === '23505') {
    return res.status(409).json({ message: 'email is already registered' });
  }

  console.error('auth DB query failed:', error);
  return res.status(500).json({ message: 'Internal Server Error' });
} finally {
  if (conn) {
    await conn.end();
  }
}
```

### 例外分類の基本方針

- `Invalid request` / 無効な email / 無効な password は `400`
- 該当ユーザーが見つからない / パスワード不一致 / session 不一致は `401`
- 実行者が対象の所有者でない場合は `403`
- `mind_maps` や `nodes` が存在しない場合は `404`
- `users.email` の重複などの DB 制約違反は `409`
- ロック中は `423`
- それ以外の SQL/DB 失敗は `500`

## References

- docs/adr/0005-authentication-architecture.md
- docs/adr/0006-authentication-implementation-checklist.md
- src/presentation/auth_router.ts

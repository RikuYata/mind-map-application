# ADR 0007: 失効済み認証データは保持後に定期削除する

- Status: Accepted
- Date: 2026-08-23

## Context

- `sessions`、`access_tokens`、`refresh_tokens` は、ログアウト、リフレッシュトークンのローテーション、強制失効のために `revoked_at` を持つ。
- ログアウト時に物理削除すると、セッションとトークンの失効状態を一貫して確認できず、障害調査や不正利用の分析に必要な情報も即時に失われる。
- 一方、論理失効だけでは認証データが無期限に蓄積する。
- `access_tokens` と `refresh_tokens` は、`sessions(id, user_id)` を `ON DELETE CASCADE` で参照している。

## Decision

1. ログアウト、トークン再利用検知、パスワード変更、権限変更による失効では、認証データを即時に物理削除しない。
   - 対象の `sessions`、`access_tokens`、`refresh_tokens` に `revoked_at = NOW()` を設定する。
   - 認証時は `revoked_at IS NULL` かつ `expires_at > NOW()` のレコードだけを有効として扱う。
2. 認証データの物理削除は、日次の定期ジョブで行う。
   - `revoked_at` が設定され、かつ `expires_at` から 30 日を経過した `sessions` を削除する。
   - セッション削除時、子の `access_tokens` と `refresh_tokens` は外部キーの `ON DELETE CASCADE` により削除する。
3. 定期ジョブは、失効日時・有効期限を満たすレコードだけを対象にする。
   - 有効なセッション、未失効のトークン、保持期間内の失効データは削除しない。
   - 保持期間を変更する場合は、監査要件と障害調査要件を確認して新しいADRで決定する。

## Consequences

### Positive
- ログアウト直後から失効状態をサーバー側で確実に判定できる。
- トークンの不正利用や認証障害を調査するための保持期間を確保できる。
- 認証データが無期限に蓄積しない。

### Negative
- 日次の定期ジョブを運用する必要がある。
- 最大30日間の失効済み認証データがDBに残る。

## Implementation Notes

定期ジョブの削除条件は、以下を基準とする。

```sql
DELETE FROM sessions
WHERE revoked_at IS NOT NULL
  AND expires_at < NOW() - INTERVAL '30 days';
```

この削除は `sessions` を起点に実行する。子トークンを先に個別削除する必要はない。

## References

- docs/adr/0005-authentication-architecture.md
- db/init/01_schema.sql
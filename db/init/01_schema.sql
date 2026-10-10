-- 拡張: gen_random_uuid() を利用するため
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 既存データを破棄して、認証基盤付きの新しいテーブルを作成する
-- 本番環境では使用しない
-- DROP TABLE IF EXISTS nodes CASCADE;
-- DROP TABLE IF EXISTS mind_maps CASCADE;
-- DROP TABLE IF EXISTS access_tokens CASCADE;
-- DROP TABLE IF EXISTS refresh_tokens CASCADE;
-- DROP TABLE IF EXISTS sessions CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
  id                         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email                      TEXT NOT NULL UNIQUE,
  password_hash              TEXT NOT NULL,
  email_verified_at          TIMESTAMPTZ,
  auth_version               INTEGER NOT NULL DEFAULT 1,
  failed_login_count         INTEGER NOT NULL DEFAULT 0,
  locked_until               TIMESTAMPTZ,
  password_reset_token_hash  TEXT,
  password_reset_expires_at  TIMESTAMPTZ,
  password_reset_failure_count INTEGER NOT NULL DEFAULT 0,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (auth_version >= 1),
  CHECK (failed_login_count >= 0),
  CHECK (password_reset_failure_count >= 0)
);

CREATE TABLE sessions (
  id                         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id                    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_version            INTEGER NOT NULL DEFAULT 1,
  revoked_session_version    INTEGER,
  expires_at                 TIMESTAMPTZ NOT NULL,
  revoked_at                 TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id),
  CHECK (session_version >= 1)
);

CREATE TABLE access_tokens (
  id                         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  session_id                 TEXT NOT NULL,
  user_id                    TEXT NOT NULL,
  token_hash                 TEXT NOT NULL UNIQUE,
  expires_at                 TIMESTAMPTZ NOT NULL,
  revoked_at                 TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, user_id) REFERENCES sessions(id, user_id) ON DELETE CASCADE
);

CREATE TABLE refresh_tokens (
  id                         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  session_id                 TEXT NOT NULL,
  user_id                    TEXT NOT NULL,
  token_hash                 TEXT NOT NULL UNIQUE,
  rotation_counter           INTEGER NOT NULL DEFAULT 0,
  expires_at                 TIMESTAMPTZ NOT NULL,
  revoked_at                 TIMESTAMPTZ,
  replaced_by_token_hash     TEXT,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at               TIMESTAMPTZ,
  FOREIGN KEY (session_id, user_id) REFERENCES sessions(id, user_id) ON DELETE CASCADE
);

CREATE TABLE mind_maps (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE nodes (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  mindmap_id TEXT NOT NULL REFERENCES mind_maps(id) ON DELETE CASCADE,
  text       TEXT NOT NULL DEFAULT '',
  parent_id  TEXT REFERENCES nodes(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_access_tokens_session_id ON access_tokens (session_id);
CREATE INDEX idx_access_tokens_user_id ON access_tokens (user_id);
CREATE INDEX idx_refresh_tokens_session_id ON refresh_tokens (session_id);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_mind_maps_owner_id ON mind_maps (owner_id);
CREATE INDEX idx_nodes_mindmap_id ON nodes (mindmap_id);
CREATE INDEX idx_nodes_parent_id ON nodes (parent_id);

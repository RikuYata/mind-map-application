-- 拡張: gen_random_uuid() を利用するため
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- マインドマップ（メタデータ）
CREATE TABLE IF NOT EXISTS mind_maps (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ノード（親子関係は parent_id + sort_order で表現する）
CREATE TABLE IF NOT EXISTS nodes (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  mindmap_id TEXT NOT NULL REFERENCES mind_maps(id) ON DELETE CASCADE,
  text       TEXT NOT NULL DEFAULT '',
  parent_id  TEXT REFERENCES nodes(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_nodes_mindmap_id ON nodes (mindmap_id);
CREATE INDEX IF NOT EXISTS idx_nodes_parent_id ON nodes (parent_id);

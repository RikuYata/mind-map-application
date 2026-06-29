-- 動作確認用のサンプルデータ（不要なら本ファイルを削除して構いません）
INSERT INTO mind_maps (id, name) VALUES
  ('1', 'デモマップ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO nodes (id, mindmap_id, text, parent_id, sort_order) VALUES
  ('1', '1', 'demo', NULL, 0)
ON CONFLICT (id) DO NOTHING;

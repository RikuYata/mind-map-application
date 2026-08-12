-- 動作確認用のサンプルデータ
INSERT INTO users (
  id,
  email,
  password_hash,
  email_verified_at,
  auth_version,
  failed_login_count,
  locked_until,
  password_reset_token_hash,
  password_reset_expires_at,
  password_reset_failure_count,
  created_at,
  updated_at
)
VALUES (
  'demo-user-1',
  'demo@example.com',
  '$2b$12$8Il7dT1eu6kT7y0Yd1fDgejMec4R8s7vH9Y7yBbMhQVL8S7wv1Xc2',
  now(),
  1,
  0,
  NULL,
  NULL,
  NULL,
  0,
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO sessions (
  id,
  user_id,
  session_version,
  revoked_session_version,
  expires_at,
  revoked_at,
  created_at
)
VALUES (
  'demo-session-1',
  'demo-user-1',
  1,
  NULL,
  now() + interval '7 days',
  NULL,
  now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO mind_maps (id, owner_id, name)
VALUES ('demo-mindmap-1', 'demo-user-1', 'デモマップ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO nodes (id, mindmap_id, text, parent_id, sort_order)
VALUES ('demo-node-1', 'demo-mindmap-1', 'demo', NULL, 0)
ON CONFLICT (id) DO NOTHING;

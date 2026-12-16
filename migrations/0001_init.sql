-- Duysun v4 initial schema
-- Auth tables follow Better Auth's model, renamed to snake_case (see src/auth/auth.ts).

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  username TEXT UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  trusted INTEGER NOT NULL DEFAULT 0,
  trust_mode TEXT NOT NULL DEFAULT 'auto' CHECK (trust_mode IN ('auto', 'manual')),
  license_accepted_at TEXT,
  deleted_at TEXT
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE auth_accounts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at TEXT,
  refresh_token_expires_at TEXT,
  scope TEXT,
  password TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX auth_accounts_user ON auth_accounts (user_id);
CREATE UNIQUE INDEX auth_accounts_provider ON auth_accounts (provider_id, account_id);

CREATE TABLE verification_tokens (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX verification_tokens_identifier ON verification_tokens (identifier);

CREATE TABLE api_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  scopes TEXT NOT NULL, -- JSON array: ["read","write"]
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX api_tokens_user ON api_tokens (user_id);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users (id),
  parent_id TEXT REFERENCES posts (id),
  correction_of_id TEXT REFERENCES posts (id),
  type TEXT CHECK (type IS NULL OR type IN ('question', 'announcement', 'information', 'reply')),
  language TEXT,
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source_url TEXT,
  submission_channel TEXT NOT NULL CHECK (submission_channel IN ('web', 'api')),
  ai_assisted INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('pending_review', 'published', 'rejected', 'hidden', 'withdrawn')),
  status_reason TEXT,
  review_flag TEXT, -- why an auto-check sent it to review (duplicate, links)
  created_at TEXT NOT NULL,
  published_at TEXT,
  withdrawn_at TEXT,
  like_count INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  accepted_reply_id TEXT REFERENCES posts (id),
  CHECK (parent_id IS NULL OR correction_of_id IS NULL)
);
CREATE INDEX posts_feed ON posts (status, published_at DESC, id DESC) WHERE parent_id IS NULL AND correction_of_id IS NULL;
CREATE INDEX posts_parent ON posts (parent_id, status, published_at);
CREATE INDEX posts_correction ON posts (correction_of_id, status);
CREATE INDEX posts_type ON posts (type, status, published_at DESC);
CREATE INDEX posts_language ON posts (language, status, published_at DESC);
CREATE INDEX posts_author ON posts (author_id, created_at DESC);
CREATE INDEX posts_queue ON posts (status, created_at) WHERE status = 'pending_review';
CREATE INDEX posts_hash ON posts (author_id, content_hash, created_at);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  search_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX tags_search_key ON tags (search_key);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags (id),
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX post_tags_tag ON post_tags (tag_id, post_id);

CREATE TABLE likes (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX likes_post ON likes (post_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reply_published', 'reply_accepted', 'post_approved', 'post_rejected', 'post_hidden')),
  post_id TEXT REFERENCES posts (id),
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX notifications_user ON notifications (user_id, read_at, created_at DESC);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts (id),
  reporter_id TEXT NOT NULL REFERENCES users (id),
  category TEXT NOT NULL CHECK (category IN ('spam', 'harassment', 'personal_data', 'misleading', 'other')),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users (id),
  resolution_note TEXT
);
CREATE UNIQUE INDEX reports_one_open ON reports (post_id, reporter_id) WHERE status = 'open';
CREATE INDEX reports_queue ON reports (status, created_at);

CREATE TABLE moderation_actions (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts (id),
  moderator_id TEXT REFERENCES users (id), -- NULL = system (auto publish)
  action TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  reason TEXT,         -- shown to the author
  internal_note TEXT,  -- never public
  created_at TEXT NOT NULL
);
CREATE INDEX moderation_actions_post ON moderation_actions (post_id, created_at);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users (id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  meta TEXT, -- JSON
  created_at TEXT NOT NULL
);
CREATE INDEX audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_target ON audit_logs (target_type, target_id);

CREATE TABLE idempotency_keys (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER,
  response_body TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);

-- Development/test outbox: used only when no email provider is configured.
CREATE TABLE email_outbox (
  id TEXT PRIMARY KEY,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Full-text search over published roots and replies. body is folded text (see src/lib/text.ts).
CREATE VIRTUAL TABLE posts_fts USING fts5 (post_id UNINDEXED, body, tokenize = 'unicode61 remove_diacritics 2');

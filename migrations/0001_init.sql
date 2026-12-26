-- VerseCraft 2.0 D1 Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar_color TEXT NOT NULL DEFAULT '#D4A853',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS verses (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  author_id TEXT,
  author_name TEXT NOT NULL DEFAULT 'Anonymous',
  author_handle TEXT,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  translation TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'english',
  script TEXT NOT NULL DEFAULT 'latin',
  theme TEXT NOT NULL DEFAULT 'nocturne',
  form TEXT NOT NULL DEFAULT 'shayari',
  tags_json TEXT NOT NULL DEFAULT '[]',
  design_json TEXT NOT NULL,
  has_thumbnail INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public',
  likes_count INTEGER NOT NULL DEFAULT 0,
  bookmarks_count INTEGER NOT NULL DEFAULT 0,
  views_count INTEGER NOT NULL DEFAULT 0,
  remixes_count INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  embedding_synced INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_verses_public_created ON verses(visibility, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verses_public_likes ON verses(visibility, likes_count DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verses_public_theme ON verses(visibility, theme, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verses_public_lang ON verses(visibility, language, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verses_author ON verses(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verses_featured ON verses(is_featured, created_at DESC);

CREATE TABLE IF NOT EXISTS likes (
  actor_id TEXT NOT NULL,
  verse_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (actor_id, verse_id),
  FOREIGN KEY (verse_id) REFERENCES verses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_likes_verse ON likes(verse_id);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id TEXT NOT NULL,
  verse_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, verse_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (verse_id) REFERENCES verses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS diwans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_theme TEXT NOT NULL DEFAULT 'nocturne',
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_diwans_user ON diwans(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS diwan_items (
  diwan_id TEXT NOT NULL,
  verse_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (diwan_id, verse_id),
  FOREIGN KEY (diwan_id) REFERENCES diwans(id) ON DELETE CASCADE,
  FOREIGN KEY (verse_id) REFERENCES verses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS daily_verses (
  date_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  translation TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'hinglish',
  theme TEXT NOT NULL DEFAULT 'nocturne',
  author_note TEXT NOT NULL DEFAULT '',
  prompt_title TEXT NOT NULL,
  prompt_body TEXT NOT NULL,
  design_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_assets (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  prompt TEXT NOT NULL,
  model TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_assets_kind_created ON ai_assets(kind, created_at DESC);

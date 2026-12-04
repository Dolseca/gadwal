-- Gadwal database (Cloudflare D1). Safe to run more than once.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,   -- SHA-256 of the invite code; the code itself is never stored
  created_at INTEGER NOT NULL,
  last_seen INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS docs (
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,               -- core, plan, log, chat, study, memory
  body TEXT NOT NULL,               -- JSON
  version INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, name)
);

CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,             -- e.g. exam:2026:g12:science
  value TEXT NOT NULL,              -- JSON
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS usage (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,                -- YYYY-MM-DD, Cairo time
  kind TEXT NOT NULL,               -- chat, plan, study
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, kind)
);

-- Friends: each person has a short friend code; a request becomes a friendship when the other side accepts.
CREATE TABLE IF NOT EXISTS friend_codes (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS friends (
  a TEXT NOT NULL,                  -- who asked
  b TEXT NOT NULL,                  -- who was asked
  status TEXT NOT NULL,             -- pending or ok
  created_at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS friends_b ON friends (b);

-- What friends can see: name, online or studying now, today's progress, streak.
CREATE TABLE IF NOT EXISTS presence (
  user_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  state TEXT NOT NULL,              -- online or studying
  detail TEXT NOT NULL,             -- what they are studying
  since INTEGER,
  stats TEXT NOT NULL,              -- JSON: done, total, streak
  shared INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

-- Photos that prove a task was done (small JPEGs, kept 30 days), visible to the owner and their friends.
CREATE TABLE IF NOT EXISTS proofs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  title TEXT NOT NULL,
  day TEXT NOT NULL,
  img TEXT NOT NULL,                -- base64 JPEG
  ok INTEGER,                       -- 1 the AI thinks it shows the task, 0 it doesn't, NULL not checked
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS proofs_user ON proofs (user_id, created_at);

-- Study groups: a name, a join code, members, and a group chat (with automatic "started studying" / "finished" events).
CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  owner TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS group_members_user ON group_members (user_id);
CREATE TABLE IF NOT EXISTS group_msgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,               -- text, study (started studying), proof (finished with a photo), join, leave
  text TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',     -- proof id for "proof" events
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS group_msgs_group ON group_msgs (group_id, id);

-- Photos and voice notes sent in group chats (kept 30 days).
CREATE TABLE IF NOT EXISTS group_media (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,               -- photo or voice
  mime TEXT NOT NULL,
  data TEXT NOT NULL,               -- base64
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS group_media_group ON group_media (group_id, created_at);

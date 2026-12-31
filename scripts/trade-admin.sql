CREATE TABLE IF NOT EXISTS challenge_owner (
  id INTEGER PRIMARY KEY CHECK(id=1),
  email TEXT NOT NULL COLLATE NOCASE,
  google_sub TEXT
);
CREATE TABLE IF NOT EXISTS challenge_revisions (
  version INTEGER PRIMARY KEY,
  document TEXT NOT NULL CHECK(json_valid(document)),
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

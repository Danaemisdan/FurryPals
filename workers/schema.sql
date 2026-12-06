CREATE TABLE IF NOT EXISTS quota_ledger (
  account_key TEXT PRIMARY KEY,
  free_used INTEGER NOT NULL DEFAULT 0,
  paid_credits INTEGER NOT NULL DEFAULT 0,
  total_applied INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs_cache (
  cache_key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS applications_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_key TEXT NOT NULL,
  company TEXT NOT NULL,
  title TEXT NOT NULL,
  channel TEXT NOT NULL,
  created_at TEXT NOT NULL
);

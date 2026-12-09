-- Atomic per-minute request counters. Only SHA-256 actor hashes are stored;
-- raw IP addresses and account identifiers are never persisted.
CREATE TABLE IF NOT EXISTS rate_limit_windows (
  actor_hash TEXT NOT NULL,
  access_tier TEXT NOT NULL CHECK (access_tier IN ('public', 'private')),
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  PRIMARY KEY (actor_hash, access_tier, window_start)
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_windows_expiry
  ON rate_limit_windows(window_start);

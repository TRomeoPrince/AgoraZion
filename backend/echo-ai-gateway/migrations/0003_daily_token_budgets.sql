-- Daily token budgets are per hashed visitor (public) or authenticated account (private).
-- Reservations are made before provider calls and settled to actual token usage afterward.
CREATE TABLE IF NOT EXISTS ai_budget_windows (
  actor_hash TEXT NOT NULL,
  access_tier TEXT NOT NULL CHECK (access_tier IN ('public', 'private')),
  day_start INTEGER NOT NULL,
  reserved_tokens INTEGER NOT NULL DEFAULT 0 CHECK (reserved_tokens >= 0),
  used_tokens INTEGER NOT NULL DEFAULT 0 CHECK (used_tokens >= 0),
  PRIMARY KEY (actor_hash, access_tier, day_start)
);
CREATE INDEX IF NOT EXISTS idx_ai_budget_windows_day
  ON ai_budget_windows(day_start);

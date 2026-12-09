-- Stores usage counters only; never store prompts, completions, tokens or IP addresses.
CREATE TABLE IF NOT EXISTS usage_events (
 request_id TEXT PRIMARY KEY,
 actor_hash TEXT,
 access_tier TEXT NOT NULL CHECK (access_tier IN ('public','private')),
 model TEXT NOT NULL,
 routed_model TEXT NOT NULL,
 fallback_used INTEGER NOT NULL DEFAULT 0 CHECK (fallback_used IN (0,1)),
 prompt_tokens INTEGER,
 completion_tokens INTEGER,
 total_tokens INTEGER,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_actor_created ON usage_events(actor_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_usage_access_created ON usage_events(access_tier, created_at);

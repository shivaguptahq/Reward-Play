-- Additive migration: server-authoritative one-time diamond claims for Zombie Survival (Levels 1-15).
-- Composite PRIMARY KEY guarantees each diamond can be credited at most once per user.

CREATE TABLE IF NOT EXISTS zombie_diamond_claims (
  telegram_id INTEGER NOT NULL,
  level_num INTEGER NOT NULL,
  diamond_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  credited_units INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (telegram_id, level_num, diamond_id)
);

CREATE INDEX IF NOT EXISTS idx_zombie_diamond_claims_user
  ON zombie_diamond_claims (telegram_id, created_at);

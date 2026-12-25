-- Optional additive migration (NOT applied remotely yet — awaiting approval).
-- Stores suspicious Zombie Survival diamond claim attempts for admin review.
-- Never auto-bans users or deducts wallet balances.

CREATE TABLE IF NOT EXISTS zombie_claim_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id TEXT NOT NULL,
  session_id TEXT,
  level_num INTEGER,
  diamond_id TEXT,
  reason TEXT NOT NULL,
  elapsed_sec REAL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_zombie_claim_audit_user
  ON zombie_claim_audit (telegram_id, created_at_ms DESC);

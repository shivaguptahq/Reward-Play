-- Migration 0002: Extend users/transactions and add feature, security, and admin tables.
-- Note: All stored balance, reward, and coin integer values use smallest units:
--   1 Diamond = 1,000,000 micro-diamonds (INTEGER) to preserve 6-decimal mining/snake precision safely.

ALTER TABLE users ADD COLUMN last_active_at INTEGER;
ALTER TABLE users ADD COLUMN mining_level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN level INTEGER NOT NULL DEFAULT 1;

ALTER TABLE transactions ADD COLUMN source TEXT DEFAULT 'system';
ALTER TABLE transactions ADD COLUMN session_key TEXT;
ALTER TABLE transactions ADD COLUMN idempotency_key TEXT;

CREATE INDEX IF NOT EXISTS idx_users_unique_id
ON users(unique_id);

CREATE INDEX IF NOT EXISTS idx_users_last_active
ON users(last_active_at);

CREATE INDEX IF NOT EXISTS idx_users_created_at
ON users(created_at);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id_desc
ON transactions(telegram_id, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency
ON transactions(idempotency_key)
WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS mining_sessions (
    id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    start_time INTEGER NOT NULL,
    end_time INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    mining_rate_units INTEGER NOT NULL,
    mining_level INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    reward_units INTEGER NOT NULL DEFAULT 0,
    claimed_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_mining_user_status
ON mining_sessions(telegram_id, status);

CREATE TABLE IF NOT EXISTS checkin_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT NOT NULL,
    day_number INTEGER NOT NULL,
    claim_date TEXT NOT NULL,
    reward_units INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id),
    UNIQUE(telegram_id, day_number),
    UNIQUE(telegram_id, claim_date)
);

CREATE TABLE IF NOT EXISTS spin_states (
    telegram_id TEXT PRIMARY KEY,
    last_free_spin_at INTEGER,
    total_spins INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE TABLE IF NOT EXISTS spin_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    spin_type TEXT NOT NULL,
    cost_units INTEGER NOT NULL DEFAULT 0,
    segment_index INTEGER NOT NULL,
    prize_units INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE TABLE IF NOT EXISTS link_verifications (
    session_id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    url TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    required_duration_ms INTEGER NOT NULL,
    away_observed INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'verifying',
    verified_at INTEGER,
    claimed INTEGER NOT NULL DEFAULT 0,
    claim_date TEXT NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_link_verifications_user_task
ON link_verifications(telegram_id, task_id, claim_date);

CREATE TABLE IF NOT EXISTS task_completions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    completion_key TEXT NOT NULL,
    reward_units INTEGER NOT NULL DEFAULT 0,
    claim_date TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id),
    UNIQUE(telegram_id, completion_key)
);

CREATE INDEX IF NOT EXISTS idx_task_completions_user_date
ON task_completions(telegram_id, claim_date);

CREATE TABLE IF NOT EXISTS ad_sessions (
    nonce TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'started',
    completed_at INTEGER,
    reward_units INTEGER NOT NULL DEFAULT 0,
    claim_date TEXT NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_ad_sessions_user_date
ON ad_sessions(telegram_id, claim_date, status);

CREATE TABLE IF NOT EXISTS snake_sessions (
    session_id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    eaten_count INTEGER NOT NULL DEFAULT 0,
    total_reward_units INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    last_eaten_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE TABLE IF NOT EXISTS withdrawals (
    id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    method TEXT NOT NULL,
    destination TEXT NOT NULL DEFAULT '',
    amount_units INTEGER NOT NULL,
    diamonds INTEGER NOT NULL,
    rupees REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    reviewed_by TEXT,
    reviewed_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_status_created
ON withdrawals(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_withdrawals_user_created
ON withdrawals(telegram_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_telegram_id TEXT NOT NULL,
    target_telegram_id TEXT,
    action TEXT NOT NULL,
    delta_balance_units INTEGER NOT NULL DEFAULT 0,
    delta_coins_units INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL,
    metadata TEXT,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_logs_created
ON admin_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS idempotency_keys (
    key TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL
);

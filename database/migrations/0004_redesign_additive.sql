-- Migration 0004: Additive schema updates for Reward Play redesign & server-configurable economy.
-- STRICTLY ADDITIVE ONLY: No DROP, RENAME, TRUNCATE, DELETE, or existing row mutation.
-- Preserves all existing 15 tables, user balances, transactions, withdrawals, referrals, and mining history.
-- Note: All stored balance, reward, and coin integer values continue using UNIT_SCALE = 1,000,000 micro-diamonds per Diamond.

-- 1. Users: add non-withdrawable ad bonus balance, UI preferences, avatar cosmetic, and mining settlement marker.
ALTER TABLE users ADD COLUMN bonus_balance INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN sound_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN notifications_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN avatar_id TEXT NOT NULL DEFAULT 'leaf_1';
ALTER TABLE users ADD COLUMN mining_settled_at INTEGER;

-- 2. Transactions: distinguish withdrawable ('main') vs non-withdrawable ('bonus') ledger entries and IST day tracking.
ALTER TABLE transactions ADD COLUMN balance_kind TEXT NOT NULL DEFAULT 'main';
ALTER TABLE transactions ADD COLUMN created_day_ist TEXT;
ALTER TABLE transactions ADD COLUMN created_at_ms INTEGER;

CREATE INDEX IF NOT EXISTS idx_transactions_user_kind_day
ON transactions(telegram_id, balance_kind, created_day_ist);

CREATE INDEX IF NOT EXISTS idx_transactions_user_kind_ms
ON transactions(telegram_id, balance_kind, created_at_ms DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_created_at
ON transactions(telegram_id, created_at);

-- 3. Withdrawals: support masked bank transfer payout details (full details gated to authorized admins only).
ALTER TABLE withdrawals ADD COLUMN payout_details_json TEXT;
ALTER TABLE withdrawals ADD COLUMN bank_account_masked TEXT;

-- 4. Tasks, Spin & Ad Sessions: track task category (daily/weekly/special), period key, and target balance kind.
ALTER TABLE task_completions ADD COLUMN category TEXT NOT NULL DEFAULT 'daily';
ALTER TABLE task_completions ADD COLUMN period_key TEXT;
ALTER TABLE task_completions ADD COLUMN balance_kind TEXT NOT NULL DEFAULT 'main';

CREATE INDEX IF NOT EXISTS idx_task_completions_user_cat_period
ON task_completions(telegram_id, category, period_key);

ALTER TABLE spin_claims ADD COLUMN balance_kind TEXT NOT NULL DEFAULT 'main';
ALTER TABLE ad_sessions ADD COLUMN balance_kind TEXT NOT NULL DEFAULT 'main';

CREATE INDEX IF NOT EXISTS idx_mining_sessions_status
ON mining_sessions(status, telegram_id);

-- 5. Server-side configurable economy & limits.
CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    description TEXT,
    updated_by TEXT,
    updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO app_config (key, value_json, description, updated_by, updated_at)
VALUES
(
    'economy.conversion',
    '{"diamondsPerUnit":1000,"rupeesPerUnit":100,"minWithdrawDiamonds":1000,"maxWithdrawDiamonds":100000,"dailyWithdrawableCap":50}',
    'Diamond-to-INR conversion, withdrawal bounds, and global daily withdrawable earning cap',
    'migration_0004',
    0
),
(
    'economy.games',
    '{"block_puzzle":{"minReward":2,"maxReward":5,"dailyLimit":5,"minDurationMs":15000,"minMoves":6},"fruit_merge":{"minReward":2,"maxReward":5,"dailyLimit":5,"minDurationMs":15000,"minMoves":6},"snake":{"minReward":2,"maxReward":5,"dailyLimit":5,"minDurationMs":15000,"minMoves":6}}',
    'Per-game reward range, daily play cap, and minimum session validity rules',
    'migration_0004',
    0
),
(
    'economy.referral',
    '{"rewardDiamonds":10,"requiredActiveDays":3,"requiredValidGames":5}',
    'Referral payout and qualification gates for invited friends',
    'migration_0004',
    0
),
(
    'economy.checkin',
    '{"rewards":[2,3,4,5,6,8,12],"requiresAd":false}',
    '7-day daily check-in reward schedule (no ad required)',
    'migration_0004',
    0
),
(
    'economy.ads',
    '{"watchAdBonusDiamonds":5,"dailyAdBonusLimit":5,"targetBalance":"bonus"}',
    'Ad-based rewards credited exclusively to non-withdrawable bonus_balance',
    'migration_0004',
    0
);

-- 6. Server-validated game sessions (Block Puzzle, Fruit Merge, Snake).
CREATE TABLE IF NOT EXISTS game_sessions (
    session_id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    session_nonce TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    score INTEGER NOT NULL DEFAULT 0,
    moves_count INTEGER NOT NULL DEFAULT 0,
    metrics_json TEXT,
    is_valid_game INTEGER NOT NULL DEFAULT 0,
    reward_units INTEGER NOT NULL DEFAULT 0,
    bonus_units INTEGER NOT NULL DEFAULT 0,
    week_key TEXT NOT NULL,
    claim_date_ist TEXT NOT NULL,
    client_meta_json TEXT,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_user_game_day
ON game_sessions(telegram_id, game_id, claim_date_ist, status);

CREATE INDEX IF NOT EXISTS idx_game_sessions_user_valid
ON game_sessions(telegram_id, is_valid_game, status);

CREATE INDEX IF NOT EXISTS idx_game_sessions_week
ON game_sessions(week_key, telegram_id, status);

-- 7. Per-user, per-game lifetime high scores and valid game counts.
CREATE TABLE IF NOT EXISTS game_high_scores (
    telegram_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    best_score INTEGER NOT NULL DEFAULT 0,
    games_played INTEGER NOT NULL DEFAULT 0,
    valid_games_played INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, game_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

-- 8. Real weekly leaderboard (IST week, real user scores only, no prizes or bots).
CREATE TABLE IF NOT EXISTS weekly_leaderboard (
    week_key TEXT NOT NULL,
    telegram_id TEXT NOT NULL,
    total_score INTEGER NOT NULL DEFAULT 0,
    best_single_score INTEGER NOT NULL DEFAULT 0,
    games_played INTEGER NOT NULL DEFAULT 0,
    diamonds_earned_units INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (week_key, telegram_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_weekly_leaderboard_rank
ON weekly_leaderboard(week_key, total_score DESC, updated_at ASC);

-- 9. Distinct active days per user in IST (for daily streak & 3-day referral qualification).
CREATE TABLE IF NOT EXISTS user_activity_days (
    telegram_id TEXT NOT NULL,
    activity_date TEXT NOT NULL,
    first_seen_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, activity_date),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_user_activity_days_date
ON user_activity_days(activity_date);

-- 10. In-app notifications center (rewards, referrals, withdrawals, mining settlement notices).
CREATE TABLE IF NOT EXISTS user_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
ON user_notifications(telegram_id, is_read, created_at DESC);

-- 11. Cosmetics, in-game retries & shields unlocked using non-withdrawable bonus_balance.
CREATE TABLE IF NOT EXISTS user_unlocks (
    telegram_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    item_type TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unlocked_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, item_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

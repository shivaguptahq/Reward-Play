-- Migration 0005: Additive schema for RewardPlay 5-Game Platform
-- STRICTLY ADDITIVE ONLY: Preserves all existing tables, user balances, transactions, and 0001-0004 columns.
-- All Diamond amounts use integer UNIT_SCALE = 1,000,000 micro-diamonds per 1.00 Diamond.

-- 1. Extend users with granular audio/haptic/language settings
ALTER TABLE users ADD COLUMN music_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN effects_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN vibration_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN language TEXT NOT NULL DEFAULT 'en';

-- 2. Extend game_sessions (created in 0004) with level, mode, seed, validation, stars, and ad flags
ALTER TABLE game_sessions ADD COLUMN level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE game_sessions ADD COLUMN mode TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE game_sessions ADD COLUMN seed TEXT;
ALTER TABLE game_sessions ADD COLUMN game_version TEXT NOT NULL DEFAULT '1.0.0';
ALTER TABLE game_sessions ADD COLUMN stars INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_sessions ADD COLUMN result TEXT;
ALTER TABLE game_sessions ADD COLUMN validation_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE game_sessions ADD COLUMN reward_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE game_sessions ADD COLUMN boosted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_sessions ADD COLUMN ad_revives_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_sessions ADD COLUMN ad_pregame_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_sessions ADD COLUMN payload_json TEXT;

CREATE INDEX IF NOT EXISTS idx_game_sessions_validation
ON game_sessions(telegram_id, validation_status, started_at DESC);

-- 3. Server-configurable game parameters & limits (editable by admin without a new release)
CREATE TABLE IF NOT EXISTS game_config (
    game_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    reward_config_json TEXT NOT NULL,
    daily_diamond_cap_units INTEGER NOT NULL DEFAULT 5000000,
    daily_session_limit INTEGER NOT NULL DEFAULT 0,
    ad_limits_json TEXT NOT NULL,
    min_app_version TEXT NOT NULL DEFAULT '1.0.0',
    updated_by TEXT,
    updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO game_config (
    game_id, enabled, reward_config_json, daily_diamond_cap_units, daily_session_limit, ad_limits_json, min_app_version, updated_by, updated_at
) VALUES
(
    'global',
    1,
    '{"globalDailyGameplayCapDiamonds":5,"dailyMissionDiamonds":0.2,"weeklyChallengeDiamonds":0.5,"missionsPerDay":3,"challengesPerWeek":3}',
    5000000,
    0,
    '{}',
    '1.0.0',
    'migration_0005',
    0
),
(
    'brain_battle',
    1,
    '{"perCorrectDiamonds":0.02,"perfectBonusDiamonds":0.1,"questionsPerQuiz":10,"secondsPerQuestion":15,"minDurationMs":12000}',
    1500000,
    5,
    '{"result_double":5,"lifeline_5050":3}',
    '1.0.0',
    'migration_0005',
    0
),
(
    'territory_wars',
    1,
    '{"tier10Diamonds":0.1,"tier25Diamonds":0.2,"tierFirstDiamonds":0.3,"tierFirst50Diamonds":0.4,"minDurationSec":45,"minPeakPct":5,"maxMatchesPerDay":8}',
    3200000,
    8,
    '{"result_double":5,"start_shield":3}',
    '1.0.0',
    'migration_0005',
    0
),
(
    'tiny_kingdom',
    1,
    '{"firstClearDiamonds":0.3,"replayDiamonds":0.05,"bossFirstClearDiamonds":1.0,"minDurationMs":20000,"maxReplaysPerDay":6}',
    5000000,
    6,
    '{"victory_double":5,"defeat_revive":3,"start_bp":3}',
    '1.0.0',
    'migration_0005',
    0
),
(
    'pizza_empire',
    1,
    '{"dayClearDiamonds":0.15,"maxDaysPerDay":8,"minDurationMs":20000}',
    2400000,
    8,
    '{"day_double":4,"vip_rush":3}',
    '1.0.0',
    'migration_0005',
    0
),
(
    'maze_escape',
    1,
    '{"firstClearMinDiamonds":0.2,"firstClearMaxDiamonds":0.5,"replayDiamonds":0.05,"maxReplaysPerDay":6,"minDurationMs":12000}',
    5000000,
    6,
    '{"victory_double":5,"caught_revive":3,"pregame_item":3}',
    '1.0.0',
    'migration_0005',
    0
);

-- 4. Dedicated reward ledger with strict uniqueness per (telegram_id, source_type, source_id)
CREATE TABLE IF NOT EXISTS reward_ledger (
    ledger_id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    source_type TEXT NOT NULL,
    source_id TEXT NOT NULL,
    amount_units INTEGER NOT NULL,
    day_utc TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_ledger_unique_source
ON reward_ledger(telegram_id, source_type, source_id);

CREATE INDEX IF NOT EXISTS idx_reward_ledger_user_day
ON reward_ledger(telegram_id, day_utc DESC, created_at DESC);

-- 5. Per-user, per-game persistent progress, stars per level, cosmetics, and settings
CREATE TABLE IF NOT EXISTS game_progress (
    telegram_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    unlocked_level INTEGER NOT NULL DEFAULT 1,
    stars_json TEXT NOT NULL DEFAULT '{}',
    cleared_levels_json TEXT NOT NULL DEFAULT '[]',
    best_score INTEGER NOT NULL DEFAULT 0,
    games_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    total_diamonds_units INTEGER NOT NULL DEFAULT 0,
    cosmetics_json TEXT NOT NULL DEFAULT '{}',
    settings_json TEXT NOT NULL DEFAULT '{}',
    extra_json TEXT NOT NULL DEFAULT '{}',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, game_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

-- 6. Daily counters for gameplay caps (global & per-game) and ad placement limits
CREATE TABLE IF NOT EXISTS daily_counters (
    telegram_id TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    scope TEXT NOT NULL,
    diamonds_earned_units INTEGER NOT NULL DEFAULT 0,
    rewarded_sessions INTEGER NOT NULL DEFAULT 0,
    ad_counts_json TEXT NOT NULL DEFAULT '{}',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, day_utc, scope),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_daily_counters_day_scope
ON daily_counters(day_utc, scope, diamonds_earned_units DESC);

-- 7. Ad event audit trail (offered, completed, failed)
CREATE TABLE IF NOT EXISTS ad_events (
    id TEXT PRIMARY KEY,
    telegram_id TEXT NOT NULL,
    session_id TEXT,
    game_id TEXT NOT NULL,
    placement TEXT NOT NULL,
    format TEXT NOT NULL,
    status TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    reason TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_ad_events_user_day_placement
ON ad_events(telegram_id, day_utc, game_id, placement, status);

-- 8. Brain Battle Quiz Question Bank (supports admin overrides/custom questions + 550+ built-in questions)
CREATE TABLE IF NOT EXISTS quiz_questions (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question_text TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_id INTEGER NOT NULL,
    explanation TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    source TEXT NOT NULL DEFAULT 'original',
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_cat_diff_active
ON quiz_questions(category, difficulty, active, language);

CREATE TABLE IF NOT EXISTS quiz_question_history (
    telegram_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    quiz_seq INTEGER NOT NULL,
    answered_correct INTEGER NOT NULL DEFAULT 0,
    seen_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, question_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_history_seq
ON quiz_question_history(telegram_id, quiz_seq DESC);

CREATE TABLE IF NOT EXISTS quiz_daily_sets (
    day_utc TEXT PRIMARY KEY,
    question_ids_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_reports (
    id TEXT PRIMARY KEY,
    question_id TEXT NOT NULL,
    telegram_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

-- 9. Daily Missions, Weekly Challenges, and Tiered Achievements (Bronze / Silver / Gold)
CREATE TABLE IF NOT EXISTS user_missions (
    telegram_id TEXT NOT NULL,
    period_type TEXT NOT NULL,
    period_key TEXT NOT NULL,
    mission_id TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL DEFAULT 1,
    reward_units INTEGER NOT NULL DEFAULT 200000,
    claimed_at INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, period_type, period_key, mission_id),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
    telegram_id TEXT NOT NULL,
    achievement_id TEXT NOT NULL,
    tier TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL DEFAULT 1,
    unlocked_at INTEGER,
    claimed_at INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (telegram_id, achievement_id, tier),
    FOREIGN KEY (telegram_id) REFERENCES users(telegram_id)
);

-- 10. Minimal non-PII gameplay & ad analytics
CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT NOT NULL,
    event_name TEXT NOT NULL,
    game_id TEXT NOT NULL,
    session_id TEXT,
    meta_json TEXT,
    day_utc TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_game_event_day
ON analytics_events(game_id, event_name, day_utc);

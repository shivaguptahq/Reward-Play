-- Migration 0003: Add permanent referral codes to users and atomic referrals ledger table.
-- Safe and non-destructive: preserves all existing users, balances, and transactions.
-- Existing users receive referral codes automatically on their next authenticated session.

ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN referred_by_user_id INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code
ON users(referral_code)
WHERE referral_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_referred_by
ON users(referred_by_user_id);

CREATE TABLE IF NOT EXISTS referrals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inviter_user_id INTEGER NOT NULL,
    inviter_telegram_id TEXT NOT NULL,
    referred_user_id INTEGER UNIQUE NOT NULL,
    referred_telegram_id TEXT UNIQUE NOT NULL,
    referral_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reward_units INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    qualified_at INTEGER,
    rewarded_at INTEGER,
    FOREIGN KEY (inviter_user_id) REFERENCES users(id),
    FOREIGN KEY (referred_user_id) REFERENCES users(id),
    CHECK (inviter_user_id != referred_user_id),
    CHECK (inviter_telegram_id != referred_telegram_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_inviter_created
ON referrals(inviter_telegram_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referrals_inviter_status
ON referrals(inviter_telegram_id, status);

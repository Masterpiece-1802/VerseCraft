-- VerseCraft 2.0 Security & Recovery Migration
-- Adds optional SHA-256 recovery code hash so passcode-only users never lose paid accounts.
ALTER TABLE users ADD COLUMN recovery_hash TEXT;

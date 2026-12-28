-- Meloosy: initial database foundation.
-- Authentication and profile creation will be added in a later migration.

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  alias TEXT NOT NULL,
  birth_year INTEGER,
  city TEXT,
  bio TEXT,
  connection_intent TEXT NOT NULL DEFAULT 'both'
    CHECK (connection_intent IN ('friendship', 'romantic', 'both')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS tracks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  isrc TEXT,
  version_label TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tracks_isrc
  ON tracks(isrc) WHERE isrc IS NOT NULL;

CREATE TABLE IF NOT EXISTS daily_selections (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_daily_selections_active
  ON daily_selections(track_id, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS idx_daily_selections_profile
  ON daily_selections(profile_id, starts_at DESC);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  profile_a_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  profile_b_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (profile_a_id < profile_b_id),
  UNIQUE (profile_a_id, profile_b_id, track_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_profile_a ON matches(profile_a_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_profile_b ON matches(profile_b_id, created_at DESC);

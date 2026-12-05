-- NEXUS v1.3: operational workflows for verification, ticket lifecycle, games and scheduling.
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS claimed_by text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS transcript jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS close_reason text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reopened_at timestamptz;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS tickets_open_lookup_idx ON tickets(guild_id,opener_id,status);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id text PRIMARY KEY,
  guild_id text NOT NULL,
  user_id text NOT NULL,
  answer_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS verification_challenges_expiry_idx ON verification_challenges(expires_at);

CREATE TABLE IF NOT EXISTS calendar_event_reminders (
  event_id bigint NOT NULL REFERENCES guild_calendar_events(id) ON DELETE CASCADE,
  reminder_minutes integer NOT NULL,
  sent_at timestamptz,
  PRIMARY KEY(event_id,reminder_minutes)
);

CREATE TABLE IF NOT EXISTS economy_game_sessions (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  user_id text NOT NULL,
  game text NOT NULL,
  wager bigint NOT NULL DEFAULT 0 CHECK(wager >= 0),
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  payout bigint NOT NULL DEFAULT 0 CHECK(payout >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS economy_game_history_idx ON economy_game_sessions(guild_id,user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS backup_restore_runs (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  backup_id bigint NOT NULL REFERENCES server_backups(id) ON DELETE CASCADE,
  actor_id text NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','completed','partial','failed')),
  report jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS dashboard_saved_views (
  user_id text NOT NULL,
  guild_id text NOT NULL,
  view_key text NOT NULL,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,guild_id,view_key)
);

CREATE TABLE IF NOT EXISTS guild_reports (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  reporter_id text NOT NULL,
  target_id text,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','dismissed')),
  reviewed_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guild_reports_queue_idx ON guild_reports(guild_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_exemptions (
  guild_id text NOT NULL,
  subject_type text NOT NULL CHECK(subject_type IN ('user','role','channel','action')),
  subject_id text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(guild_id,subject_type,subject_id)
);

CREATE TABLE IF NOT EXISTS security_actor_windows (
  guild_id text NOT NULL,
  actor_id text NOT NULL,
  action_key text NOT NULL,
  event_times timestamptz[] NOT NULL DEFAULT '{}',
  last_action_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(guild_id,actor_id,action_key)
);
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS audit_entry_id text;
CREATE UNIQUE INDEX IF NOT EXISTS audit_events_entry_unique_idx ON audit_events(guild_id,audit_entry_id) WHERE audit_entry_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS bot_action_queue (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  requested_by text NOT NULL,
  action text NOT NULL CHECK(action IN ('backup.create','backup.restore')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','completed','failed')),
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS bot_action_queue_pending_idx ON bot_action_queue(status,created_at) WHERE status='queued';
ALTER TABLE server_backups ADD COLUMN IF NOT EXISTS checksum text;
CREATE INDEX IF NOT EXISTS server_backups_guild_created_idx ON server_backups(guild_id,created_at DESC);

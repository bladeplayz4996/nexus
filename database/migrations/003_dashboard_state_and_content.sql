-- NEXUS v1.2: durable dashboard state and normalized community content.
CREATE TABLE IF NOT EXISTS dashboard_user_state (
  user_id text PRIMARY KEY,
  last_guild_id text,
  last_section text NOT NULL DEFAULT 'general',
  last_page text NOT NULL DEFAULT 'Main',
  sidebar_collapsed boolean NOT NULL DEFAULT false,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dashboard_user_state_guild_idx ON dashboard_user_state(last_guild_id);

CREATE TABLE IF NOT EXISTS message_templates (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'embed' CHECK (kind IN ('plain','embed')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(guild_id,name)
);
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'embed';
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS updated_by text;
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS message_templates_guild_idx ON message_templates(guild_id,updated_at DESC);

CREATE TABLE IF NOT EXISTS guild_forms (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  submission_channel_id text,
  review_role_ids text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(guild_id,name)
);
CREATE TABLE IF NOT EXISTS form_submissions (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  form_id bigint NOT NULL REFERENCES guild_forms(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  reviewer_id text,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS form_submissions_queue_idx ON form_submissions(guild_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS guild_calendar_events (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  channel_id text,
  reminder_minutes integer[] NOT NULL DEFAULT '{60,10}',
  created_by text NOT NULL,
  announced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guild_calendar_due_idx ON guild_calendar_events(starts_at) WHERE announced_at IS NULL;

CREATE TABLE IF NOT EXISTS custom_command_definitions (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  trigger text NOT NULL,
  response jsonb NOT NULL DEFAULT '{}'::jsonb,
  cooldown_seconds integer NOT NULL DEFAULT 3 CHECK(cooldown_seconds BETWEEN 0 AND 86400),
  channel_ids text[] NOT NULL DEFAULT '{}',
  role_ids text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  created_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(guild_id,trigger)
);

CREATE TABLE IF NOT EXISTS reaction_role_panels (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  channel_id text NOT NULL,
  message_id text,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  selection_mode text NOT NULL DEFAULT 'multiple' CHECK(selection_mode IN ('single','multiple')),
  created_by text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reaction_role_options (
  id bigserial PRIMARY KEY,
  panel_id bigint NOT NULL REFERENCES reaction_role_panels(id) ON DELETE CASCADE,
  role_id text NOT NULL,
  emoji text NOT NULL,
  label text NOT NULL,
  UNIQUE(panel_id,role_id),
  UNIQUE(panel_id,emoji)
);

CREATE TABLE IF NOT EXISTS birthday_profiles (
  guild_id text NOT NULL,
  user_id text NOT NULL,
  month smallint NOT NULL CHECK(month BETWEEN 1 AND 12),
  day smallint NOT NULL CHECK(day BETWEEN 1 AND 31),
  timezone text NOT NULL DEFAULT 'UTC',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(guild_id,user_id)
);
CREATE TABLE IF NOT EXISTS afk_profiles (
  guild_id text NOT NULL,
  user_id text NOT NULL,
  reason text NOT NULL DEFAULT 'AFK',
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(guild_id,user_id)
);

CREATE TABLE IF NOT EXISTS backup_snapshots (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  created_by text NOT NULL,
  snapshot jsonb NOT NULL,
  checksum text NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','restoring','restored','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS backup_snapshots_retention_idx ON backup_snapshots(guild_id,created_at DESC);

CREATE TABLE IF NOT EXISTS security_incidents (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  actor_id text,
  incident_type text NOT NULL,
  risk_score integer NOT NULL DEFAULT 0 CHECK(risk_score BETWEEN 0 AND 100),
  action_taken text NOT NULL DEFAULT 'logged',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS security_incidents_guild_idx ON security_incidents(guild_id,created_at DESC);

CREATE TABLE IF NOT EXISTS scheduled_announcements (
  id bigserial PRIMARY KEY,
  guild_id text NOT NULL,
  channel_id text NOT NULL,
  payload jsonb NOT NULL,
  send_at timestamptz NOT NULL,
  created_by text NOT NULL,
  sent_at timestamptz,
  failed_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scheduled_announcements_due_idx ON scheduled_announcements(send_at) WHERE sent_at IS NULL AND failed_at IS NULL;

CREATE TABLE IF NOT EXISTS module_rate_limits (
  guild_id text NOT NULL,
  module_key text NOT NULL,
  subject_id text NOT NULL,
  action_key text NOT NULL,
  next_allowed_at timestamptz NOT NULL,
  PRIMARY KEY(guild_id,module_key,subject_id,action_key)
);

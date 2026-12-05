-- NEXUS v1.3: persistent interactive game sessions.
CREATE TABLE IF NOT EXISTS discord_game_sessions (
  id text PRIMARY KEY,
  guild_id text NOT NULL,
  game text NOT NULL CHECK(game IN ('rps','tictactoe','connect4','trivia','wordguess')),
  owner_id text NOT NULL,
  opponent_id text,
  channel_id text NOT NULL,
  message_id text,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','won','lost','draw','completed','expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS discord_game_sessions_active_idx ON discord_game_sessions(guild_id,game,status,expires_at);
CREATE INDEX IF NOT EXISTS discord_game_sessions_user_idx ON discord_game_sessions(guild_id,owner_id,status,created_at DESC);

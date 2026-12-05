import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { pool } from './pool.js';

const initial = `
CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS guild_configs (guild_id text PRIMARY KEY, config jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS moderation_cases (id bigserial PRIMARY KEY, guild_id text NOT NULL, target_id text NOT NULL, moderator_id text NOT NULL, action text NOT NULL, reason text NOT NULL DEFAULT 'No reason provided', duration_seconds bigint, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS moderation_cases_guild_created_idx ON moderation_cases(guild_id, created_at DESC);
CREATE TABLE IF NOT EXISTS warnings (id bigserial PRIMARY KEY, guild_id text NOT NULL, user_id text NOT NULL, moderator_id text NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS warnings_lookup_idx ON warnings(guild_id, user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS xp_profiles (guild_id text NOT NULL, user_id text NOT NULL, xp bigint NOT NULL DEFAULT 0 CHECK (xp >= 0), level integer NOT NULL DEFAULT 0 CHECK (level >= 0), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(guild_id,user_id));
CREATE TABLE IF NOT EXISTS dashboard_audit (id bigserial PRIMARY KEY, guild_id text NOT NULL, actor_id text NOT NULL, action text NOT NULL, details jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
`;

try {
  await pool.query(initial);
  await pool.query("INSERT INTO schema_migrations(name) VALUES ('001_initial') ON CONFLICT DO NOTHING");
  const files = (await readdir(new URL('./migrations/', import.meta.url)))
    .filter(name => /^\d+_[a-z0-9_-]+\.sql$/i.test(name)).sort();
  for (const file of files) {
    const exists = await pool.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
    if (exists.rowCount) continue;
    const sql = await readFile(new URL(`./migrations/${file}`, import.meta.url), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [file]);
      await client.query('COMMIT');
      console.log(`[NEXUS] Applied migration ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  console.log('[NEXUS] Database migrations complete');
} catch (error) {
  console.error('[NEXUS][MIGRATION]', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}

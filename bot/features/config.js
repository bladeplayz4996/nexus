import { pool } from '../../database/pool.js';
const cache = new Map();
export async function getGuildConfig(guildId) {
  const cached = cache.get(guildId); if (cached && cached.expires > Date.now()) return cached.value;
  const { rows } = await pool.query('SELECT config FROM guild_configs WHERE guild_id=$1', [guildId]);
  const value = rows[0]?.config || {};
  cache.set(guildId, { value, expires: Date.now() + 15_000 }); return value;
}
export async function getModuleConfig(guildId, key) {
  const { rows } = await pool.query('SELECT enabled,config FROM module_configs WHERE guild_id=$1 AND module_key=$2', [guildId,key]);
  return rows[0] || { enabled: false, config: {} };
}
export async function setModuleConfig(guildId,key,enabled,config,actorId=null) {
  const { rows } = await pool.query(`INSERT INTO module_configs(guild_id,module_key,enabled,config,updated_by) VALUES($1,$2,$3,$4::jsonb,$5) ON CONFLICT(guild_id,module_key) DO UPDATE SET enabled=EXCLUDED.enabled,config=EXCLUDED.config,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING *`,[guildId,key,enabled,JSON.stringify(config||{}),actorId]);
  return rows[0];
}

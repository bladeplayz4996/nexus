import { AuditLogEvent } from 'discord.js';
import { getModuleConfig } from './config.js';
import { pool } from '../../database/pool.js';

const eventNames = new Map(Object.entries(AuditLogEvent).map(([name, value]) => [value, name]));
const monitored = new Set([
  AuditLogEvent.ChannelCreate, AuditLogEvent.ChannelDelete, AuditLogEvent.ChannelUpdate,
  AuditLogEvent.ChannelOverwriteCreate, AuditLogEvent.ChannelOverwriteUpdate, AuditLogEvent.ChannelOverwriteDelete,
  AuditLogEvent.RoleCreate, AuditLogEvent.RoleDelete, AuditLogEvent.RoleUpdate,
  AuditLogEvent.MemberBanAdd, AuditLogEvent.MemberKick, AuditLogEvent.MemberRoleUpdate,
  AuditLogEvent.WebhookCreate, AuditLogEvent.WebhookUpdate, AuditLogEvent.WebhookDelete,
  AuditLogEvent.BotAdd, AuditLogEvent.GuildUpdate,
  AuditLogEvent.IntegrationCreate, AuditLogEvent.IntegrationUpdate, AuditLogEvent.IntegrationDelete,
  AuditLogEvent.EmojiCreate, AuditLogEvent.EmojiUpdate, AuditLogEvent.EmojiDelete,
  AuditLogEvent.StickerCreate, AuditLogEvent.StickerUpdate, AuditLogEvent.StickerDelete,
  AuditLogEvent.MemberPrune
].filter(value => value !== undefined));

async function recordIncident(guild, entry, actorId, eventName, count, actionTaken) {
  const details = { auditEntryId: entry.id, action: eventName, targetId: entry.targetId || null, reason: entry.reason || null, count };
  await pool.query('INSERT INTO security_incidents(guild_id,actor_id,incident_type,risk_score,action_taken,details) VALUES($1,$2,$3,$4,$5,$6::jsonb)',
    [guild.id, actorId, eventName, Math.min(100, count * 12), actionTaken, JSON.stringify(details)]);
  await pool.query('INSERT INTO audit_events(guild_id,actor_id,event_type,target_id,details,audit_entry_id) VALUES($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT DO NOTHING',
    [guild.id, actorId, `security:${eventName}`, entry.targetId || null, JSON.stringify(details), entry.id]);
}

async function countRecentActions(guildId, actorId, actionKey, windowSeconds) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const existing = await c.query('SELECT event_times FROM security_actor_windows WHERE guild_id=$1 AND actor_id=$2 AND action_key=$3 FOR UPDATE', [guildId, actorId, actionKey]);
    const cutoff = Date.now() - windowSeconds * 1000;
    const times = (existing.rows[0]?.event_times || []).map(value => new Date(value).getTime()).filter(value => value >= cutoff);
    times.push(Date.now());
    await c.query(`INSERT INTO security_actor_windows(guild_id,actor_id,action_key,event_times,last_action_at)
      VALUES($1,$2,$3,$4::timestamptz[],now()) ON CONFLICT(guild_id,actor_id,action_key)
      DO UPDATE SET event_times=EXCLUDED.event_times,last_action_at=now()`,
      [guildId, actorId, actionKey, times.map(value => new Date(value).toISOString())]);
    await c.query('COMMIT');
    return times.length;
  } catch (error) { await c.query('ROLLBACK'); throw error; }
  finally { c.release(); }
}

async function applyResponse(guild, actorId, config, eventName) {
  const member = await guild.members.fetch(actorId).catch(() => null);
  if (!member || member.id === guild.ownerId) return 'logged';
  const response = config.response || 'log';
  const reason = `Nexus anti-nuke threshold exceeded (${eventName})`;
  if (response === 'timeout' && member.moderatable) {
    await member.timeout(Math.min(Math.max(1, Number(config.timeoutMinutes || 10)), 40320) * 60000, reason);
    return 'timeout';
  }
  if (response === 'kick' && member.kickable) {
    await member.kick(reason);
    return 'kick';
  }
  if (response === 'ban' && member.bannable) {
    await member.ban({ reason, deleteMessageSeconds: 0 });
    return 'ban';
  }
  if (response === 'quarantine' && config.quarantineRoleId) {
    const role = await guild.roles.fetch(config.quarantineRoleId).catch(() => null);
    if (role?.editable && guild.members.me?.roles.highest.position > role.position) {
      const removable = member.roles.cache.filter(existing => existing.id !== guild.id && existing.id !== role.id && existing.editable && !existing.managed).map(existing => existing.id);
      if (removable.length) await member.roles.remove(removable, `${reason} • removing assignable roles`);
      await member.roles.add(role, reason);
      return 'quarantine';
    }
  }
  return 'logged';
}

export async function monitorAuditEntry(entry, guild) {
  if (!entry || !monitored.has(entry.action) || !entry.executorId || entry.executorId === guild.client.user.id) return;
  const cfg = await getModuleConfig(guild.id, 'antinuke');
  if (!cfg.enabled) return;
  const config = cfg.config || {};
  const trusted = new Set([guild.ownerId, ...(config.trustedUserIds || []), ...(config.exemptUserIds || [])]);
  if (trusted.has(entry.executorId)) return;
  const actor = await guild.members.fetch(entry.executorId).catch(() => null);
  if (actor && (config.trustedRoleIds || []).some(roleId => actor.roles.cache.has(roleId))) return;
  const eventName = eventNames.get(entry.action) || String(entry.action);
  const windowSeconds = Math.min(300, Math.max(3, Number(config.windowSeconds || 10)));
  const count = await countRecentActions(guild.id, entry.executorId, eventName, windowSeconds);
  await recordIncident(guild, entry, entry.executorId, eventName, count, 'logged');
  if (config.logChannelId) {
    const channel = await guild.channels.fetch(config.logChannelId).catch(() => null);
    if (channel?.isTextBased()) await channel.send(`🛡️ **NEXUS Security** · \`${eventName}\` by <@${entry.executorId}> · **${count}** action(s) in ${windowSeconds}s.`).catch(() => {});
  }
  const limit = Math.max(1, Math.min(100, Number(config.actionLimit || 5)));
  if (count < limit) return;
  const actionTaken = await applyResponse(guild, entry.executorId, config, eventName).catch(error => `failed: ${error.message}`);
  await pool.query('INSERT INTO security_incidents(guild_id,actor_id,incident_type,risk_score,action_taken,details) VALUES($1,$2,$3,100,$4,$5::jsonb)',
    [guild.id, entry.executorId, `threshold:${eventName}`, actionTaken, JSON.stringify({ threshold: limit, count, auditEntryId: entry.id })]);
  await pool.query('DELETE FROM security_actor_windows WHERE guild_id=$1 AND actor_id=$2 AND action_key=$3', [guild.id, entry.executorId, eventName]);
  if (config.logChannelId) {
    const channel = await guild.channels.fetch(config.logChannelId).catch(() => null);
    if (channel?.isTextBased()) await channel.send(`🚨 **NEXUS Anti-Nuke response:** \`${actionTaken}\` for <@${entry.executorId}> after ${count} ${eventName} actions.`).catch(() => {});
  }
}

export async function listSecurityIncidents(guildId, limit = 100) {
  return (await pool.query('SELECT * FROM security_incidents WHERE guild_id=$1 ORDER BY created_at DESC LIMIT $2', [guildId, Math.min(250, Math.max(1, limit))])).rows;
}

export async function cleanupSecurityWindows() {
  await pool.query("DELETE FROM security_actor_windows WHERE last_action_at < now()-interval '2 days'");
}

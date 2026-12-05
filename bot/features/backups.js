import { createHash } from 'node:crypto';
import { ChannelType } from 'discord.js';
import { pool } from '../../database/pool.js';

const serialiseOverwrite = overwrite => ({
  id: overwrite.id,
  type: overwrite.type,
  allow: overwrite.allow.bitfield.toString(),
  deny: overwrite.deny.bitfield.toString()
});

export async function buildGuildSnapshot(guild) {
  const fetched = await Promise.all([
    guild.roles.fetch().catch(() => null),
    guild.channels.fetch().catch(() => null),
    guild.emojis.fetch().catch(() => null),
    guild.stickers.fetch().catch(() => null),
    guild.bans.fetch().catch(() => null)
  ]);
  const banCollection = fetched[4];
  const bansFetched = Boolean(banCollection);
  const roles = guild.roles.cache
    .filter(role => role.id !== guild.id && !role.managed)
    .sort((a, b) => a.position - b.position)
    .map(role => ({
      sourceId: role.id, name: role.name, color: role.color, hoist: role.hoist,
      mentionable: role.mentionable, permissions: role.permissions.bitfield.toString(),
      position: role.position, unicodeEmoji: role.unicodeEmoji ?? null
    }));
  const restorableTypes = new Set([ChannelType.GuildCategory, ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildStageVoice, ChannelType.GuildForum, ChannelType.GuildMedia].filter(value => value !== undefined));
  const channels = guild.channels.cache
    .filter(channel => restorableTypes.has(channel.type))
    .sort((a, b) => a.rawPosition - b.rawPosition)
    .map(channel => ({
      sourceId: channel.id, name: channel.name, type: channel.type,
      parentSourceId: channel.parentId,
      topic: 'topic' in channel ? channel.topic : null,
      nsfw: 'nsfw' in channel ? channel.nsfw : false,
      rateLimitPerUser: 'rateLimitPerUser' in channel ? channel.rateLimitPerUser : 0,
      bitrate: 'bitrate' in channel ? channel.bitrate : undefined,
      userLimit: 'userLimit' in channel ? channel.userLimit : undefined,
      rtcRegion: 'rtcRegion' in channel ? channel.rtcRegion : undefined,
      videoQualityMode: 'videoQualityMode' in channel ? channel.videoQualityMode : undefined,
      defaultAutoArchiveDuration: 'defaultAutoArchiveDuration' in channel ? channel.defaultAutoArchiveDuration : undefined,
      defaultThreadRateLimitPerUser: 'defaultThreadRateLimitPerUser' in channel ? channel.defaultThreadRateLimitPerUser : undefined,
      permissionOverwrites: channel.permissionOverwrites?.cache.map(serialiseOverwrite) || [],
      position: channel.rawPosition
    }));
  const emojis = guild.emojis.cache.map(emoji => ({ name: emoji.name, url: emoji.imageURL({ extension: 'png', size: 256 }), roles: emoji.roles.cache.map(role => role.id) }));
  const stickers = guild.stickers.cache.map(sticker => ({ name: sticker.name, description: sticker.description, tags: sticker.tags, url: sticker.url }));
  const bans = bansFetched ? [...banCollection.values()].map(ban => ({ userId: ban.user.id, username: ban.user.tag, reason: ban.reason || 'Restored from Nexus backup' })) : [];
  return {
    schemaVersion: 2,
    createdAt: new Date().toISOString(),
    guild: {
      name: guild.name,
      verificationLevel: guild.verificationLevel,
      defaultMessageNotifications: guild.defaultMessageNotifications,
      explicitContentFilter: guild.explicitContentFilter,
      afkTimeout: guild.afkTimeout,
      systemChannelId: guild.systemChannelId,
      rulesChannelId: guild.rulesChannelId,
      publicUpdatesChannelId: guild.publicUpdatesChannelId
    },
    roles, channels, emojis, stickers, bans,
    banListCaptured: bansFetched,
    limitations: [
      'Discord resource IDs are regenerated during restore.',
      'Messages, threads, webhooks, integrations, scheduled events, onboarding, invites and external app data are not part of this structural backup.',
      'Managed roles and integration-owned resources cannot be recreated by a bot.',
      ...(bansFetched ? [] : ['Ban-list capture was unavailable; grant the bot Ban Members permission to include it.']),
      'Ban-list restore requires the bot to have Ban Members permission.'
    ]
  };
}

export async function createBackup(guild, actorId) {
  const snapshot = await buildGuildSnapshot(guild);
  const serialised = JSON.stringify(snapshot);
  const { rows } = await pool.query(
    'INSERT INTO server_backups(guild_id,created_by,snapshot) VALUES($1,$2,$3::jsonb) RETURNING id,created_at,snapshot::text AS snapshot_text',
    [guild.id, actorId, serialised]
  );
  const checksum = createHash('sha256').update(rows[0].snapshot_text).digest('hex');
  await pool.query('UPDATE server_backups SET checksum=$2 WHERE id=$1', [rows[0].id, checksum]);
  return { id: rows[0].id, created_at: rows[0].created_at, checksum, bytes: Buffer.byteLength(rows[0].snapshot_text) };
}

export async function listBackups(guildId) {
  return (await pool.query('SELECT id,created_by,created_at,checksum,octet_length(snapshot::text) AS bytes FROM server_backups WHERE guild_id=$1 ORDER BY created_at DESC LIMIT 50', [guildId])).rows;
}

export async function getBackup(guildId, id) {
  return (await pool.query('SELECT *,snapshot::text AS snapshot_text FROM server_backups WHERE guild_id=$1 AND id=$2', [guildId, id])).rows[0] || null;
}

export function buildRestorePlan(snapshot) {
  return {
    rolesToCreate: (snapshot.roles || []).length,
    channelsToCreate: (snapshot.channels || []).length,
    emojisToCreate: (snapshot.emojis || []).length,
    stickersToCreate: (snapshot.stickers || []).length,
    bansToRestore: (snapshot.bans || []).length,
    limitations: snapshot.limitations || []
  };
}

async function supportedChannelOptions(item, parentId, roleMap, guild) {
  const overwrites = (await Promise.all((item.permissionOverwrites || []).map(async overwrite => {
    let id;
    if (overwrite.type === 0) {
      id = overwrite.id === guild.id ? guild.id : (roleMap.get(overwrite.id) || (guild.roles.cache.has(overwrite.id) ? overwrite.id : null));
    } else {
      id = await guild.members.fetch(overwrite.id).then(member => member.id).catch(() => null);
    }
    return id ? { id, type: overwrite.type, allow: BigInt(overwrite.allow), deny: BigInt(overwrite.deny) } : null;
  }))).filter(Boolean);
  const options = { name: item.name, type: item.type, parent: parentId || undefined, permissionOverwrites: overwrites, reason: 'Nexus structural backup restore' };
  if (item.topic !== null && item.topic !== undefined) options.topic = item.topic;
  if (item.nsfw !== undefined) options.nsfw = item.nsfw;
  if (item.rateLimitPerUser !== undefined) options.rateLimitPerUser = item.rateLimitPerUser;
  if (item.bitrate !== undefined) options.bitrate = item.bitrate;
  if (item.userLimit !== undefined) options.userLimit = item.userLimit;
  if (item.rtcRegion !== undefined) options.rtcRegion = item.rtcRegion;
  if (item.videoQualityMode !== undefined) options.videoQualityMode = item.videoQualityMode;
  if (item.defaultAutoArchiveDuration !== undefined) options.defaultAutoArchiveDuration = item.defaultAutoArchiveDuration;
  if (item.defaultThreadRateLimitPerUser !== undefined) options.defaultThreadRateLimitPerUser = item.defaultThreadRateLimitPerUser;
  return options;
}

export async function restoreBackup(guild, backup, actorId) {
  if (!backup?.snapshot) throw new Error('Backup not found.');
  if (backup.checksum && backup.snapshot_text) {
    const actual = createHash('sha256').update(backup.snapshot_text).digest('hex');
    if (actual !== backup.checksum) throw new Error('Backup checksum validation failed; restore was stopped.');
  }
  const snapshot = backup.snapshot_text ? JSON.parse(backup.snapshot_text) : (typeof backup.snapshot === 'string' ? JSON.parse(backup.snapshot) : backup.snapshot);
  const run = (await pool.query('INSERT INTO backup_restore_runs(guild_id,backup_id,actor_id) VALUES($1,$2,$3) RETURNING id', [guild.id, backup.id, actorId])).rows[0];
  const report = { roles: [], channels: [], emojis: [], stickers: [], bans: [], errors: [], limitations: snapshot.limitations || [], mappings: { roles: {}, channels: {} } };
  const roleMap = new Map([[guild.id, guild.id]]);
  try {
    for (const item of snapshot.roles || []) {
      try {
        const role = await guild.roles.create({
          name: item.name, color: item.color, hoist: item.hoist, mentionable: item.mentionable,
          permissions: BigInt(item.permissions || '0'), unicodeEmoji: item.unicodeEmoji || undefined, reason: `Nexus backup #${backup.id} restore`
        });
        roleMap.set(item.sourceId, role.id);
        report.mappings.roles[item.sourceId] = role.id;
        report.roles.push({ source: item.name, created: role.name, id: role.id });
      } catch (error) { report.errors.push({ type: 'role', name: item.name, error: error.message }); }
    }
    for (const item of snapshot.roles || []) {
      const id = roleMap.get(item.sourceId);
      if (id) await guild.roles.fetch(id).then(role => role.setPosition(item.position).catch(() => null)).catch(() => null);
    }
    const channelMap = new Map();
    const channelMapByName = new Map();
    const ordered = [...(snapshot.channels || [])].sort((a, b) => (a.type === ChannelType.GuildCategory ? -1 : 0) - (b.type === ChannelType.GuildCategory ? -1 : 0) || a.position - b.position);
    for (const item of ordered) {
      try {
        const parent = channelMap.get(item.parentSourceId) || (item.parent ? channelMapByName.get(item.parent) : null) || null;
        const options = await supportedChannelOptions(item, parent, roleMap, guild);
        const channel = await guild.channels.create(options);
        if (item.sourceId) channelMap.set(item.sourceId, channel.id);
        channelMapByName.set(item.name, channel.id);
        if (item.sourceId) report.mappings.channels[item.sourceId] = channel.id;
        report.channels.push({ source: item.name, created: channel.name, id: channel.id });
      } catch (error) { report.errors.push({ type: 'channel', name: item.name, error: error.message }); }
    }
    for (const item of snapshot.emojis || []) {
      try {
        const emoji = await guild.emojis.create({ attachment: item.url, name: item.name, roles: (item.roles || []).map(id => roleMap.get(id)).filter(Boolean), reason: `Nexus backup #${backup.id} restore` });
        report.emojis.push({ name: emoji.name, id: emoji.id });
      } catch (error) { report.errors.push({ type: 'emoji', name: item.name, error: error.message }); }
    }
    for (const item of snapshot.stickers || []) {
      try {
        const sticker = await guild.stickers.create({ file: item.url, name: item.name, description: item.description || item.name, tags: item.tags || item.name.slice(0, 30), reason: `Nexus backup #${backup.id} restore` });
        report.stickers.push({ name: sticker.name, id: sticker.id });
      } catch (error) { report.errors.push({ type: 'sticker', name: item.name, error: error.message }); }
    }
    for (const item of snapshot.bans || []) {
      try {
        const alreadyBanned = await guild.bans.fetch(item.userId).then(() => true).catch(() => false);
        if (!alreadyBanned) await guild.bans.create(item.userId, { reason: `Nexus backup #${backup.id} ban-list restore: ${item.reason || 'No original reason'}` });
        report.bans.push({ userId: item.userId, username: item.username || null });
      } catch (error) { report.errors.push({ type: 'ban', userId: item.userId, error: error.message }); }
    }
    const g = snapshot.guild || {};
    const mappedChannel = key => channelMap.get(g[key]) || undefined;
    const update = {};
    for (const key of ['name', 'verificationLevel', 'defaultMessageNotifications', 'explicitContentFilter', 'afkTimeout']) if (g[key] !== undefined) update[key] = g[key];
    if (g.systemChannelId && mappedChannel('systemChannelId')) update.systemChannel = mappedChannel('systemChannelId');
    if (g.rulesChannelId && mappedChannel('rulesChannelId')) update.rulesChannel = mappedChannel('rulesChannelId');
    if (g.publicUpdatesChannelId && mappedChannel('publicUpdatesChannelId')) update.publicUpdatesChannel = mappedChannel('publicUpdatesChannelId');
    if (Object.keys(update).length) await guild.edit(update, `Nexus backup #${backup.id} settings restore`).catch(error => report.errors.push({ type: 'guild-settings', error: error.message }));
    const createdCount = report.roles.length + report.channels.length + report.emojis.length + report.stickers.length + report.bans.length;
    const status = report.errors.length ? (createdCount > 0 ? 'partial' : 'failed') : 'completed';
    await pool.query('UPDATE backup_restore_runs SET status=$2,report=$3::jsonb,finished_at=now() WHERE id=$1', [run.id, status, JSON.stringify(report)]);
    return { id: run.id, status, report };
  } catch (error) {
    report.errors.push({ type: 'fatal', error: error.message });
    await pool.query("UPDATE backup_restore_runs SET status='failed',report=$2::jsonb,finished_at=now() WHERE id=$1", [run.id, JSON.stringify(report)]).catch(() => {});
    throw error;
  }
}

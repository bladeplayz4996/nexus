import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/pool.js';
import { createBackup, getBackup, restoreBackup } from './backups.js';

async function sendToChannel(client, channelId, payload) {
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.send) throw new Error('Configured announcement channel is unavailable or not text-based.');
  return channel.send(payload);
}

export async function processCalendarReminders(client) {
  const { rows } = await pool.query(`
    SELECT e.id,e.guild_id,e.title,e.description,e.starts_at,e.channel_id,r.reminder_minutes
    FROM guild_calendar_events e
    CROSS JOIN LATERAL unnest(e.reminder_minutes) AS r(reminder_minutes)
    LEFT JOIN calendar_event_reminders sent ON sent.event_id=e.id AND sent.reminder_minutes=r.reminder_minutes
    WHERE e.channel_id IS NOT NULL AND r.reminder_minutes > 0 AND sent.sent_at IS NULL
      AND e.starts_at - (r.reminder_minutes * interval '1 minute') <= now()
      AND e.starts_at > now() - interval '10 minutes'
    ORDER BY e.starts_at ASC LIMIT 50`);
  for (const event of rows) {
    const claim = await pool.query(`INSERT INTO calendar_event_reminders(event_id,reminder_minutes,sent_at)
      VALUES($1,$2,now()) ON CONFLICT(event_id,reminder_minutes)
      DO UPDATE SET sent_at=now() WHERE calendar_event_reminders.sent_at IS NULL RETURNING event_id`, [event.id, event.reminder_minutes]);
    if (!claim.rows.length) continue;
    try {
      const when = Math.max(0, Math.floor((new Date(event.starts_at).getTime() - Date.now()) / 60000));
      const lead = Number(event.reminder_minutes) === 0 ? 'Starting now' : `Starting in ${when} minute${when === 1 ? '' : 's'}`;
      await sendToChannel(client, event.channel_id, {
        embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle(`📅 ${event.title}`)
          .setDescription(`${event.description || 'A server event is scheduled.'}\n\n**${lead}** · <t:${Math.floor(new Date(event.starts_at).getTime() / 1000)}:F>`)
          .setFooter({ text: 'NEXUS • Server Calendar' })]
      });
    } catch (error) {
      await pool.query('UPDATE calendar_event_reminders SET sent_at=NULL WHERE event_id=$1 AND reminder_minutes=$2', [event.id, event.reminder_minutes]);
      console.error('[NEXUS][CALENDAR REMINDER]', error.message);
    }
  }
  const due = await pool.query("SELECT id,guild_id,title,description,starts_at,channel_id FROM guild_calendar_events WHERE channel_id IS NOT NULL AND announced_at IS NULL AND starts_at<=now() ORDER BY starts_at LIMIT 50");
  for (const event of due.rows) {
    const claim = await pool.query('UPDATE guild_calendar_events SET announced_at=now() WHERE id=$1 AND announced_at IS NULL RETURNING id', [event.id]);
    if (!claim.rows.length) continue;
    try {
      await sendToChannel(client, event.channel_id, { embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle(`📅 Starting now: ${event.title}`).setDescription(event.description || 'The scheduled server event is starting now.').setFooter({ text: 'NEXUS • Server Calendar' })] });
    } catch (error) {
      await pool.query('UPDATE guild_calendar_events SET announced_at=NULL WHERE id=$1', [event.id]);
      console.error('[NEXUS][CALENDAR START]', error.message);
    }
  }
}

export async function processScheduledAnnouncements(client) {
  const { rows } = await pool.query(`SELECT id,guild_id,channel_id,payload FROM scheduled_announcements
    WHERE sent_at IS NULL AND failed_at IS NULL AND send_at<=now() ORDER BY send_at LIMIT 50`);
  for (const item of rows) {
    const claim = await pool.query('UPDATE scheduled_announcements SET sent_at=now() WHERE id=$1 AND sent_at IS NULL AND failed_at IS NULL RETURNING id', [item.id]);
    if (!claim.rows.length) continue;
    try {
      const payload = item.payload && typeof item.payload === 'object' ? item.payload : { content: String(item.payload || '') };
      await sendToChannel(client, item.channel_id, payload);
    } catch (error) {
      await pool.query('UPDATE scheduled_announcements SET sent_at=NULL,failed_at=now(),error=$2 WHERE id=$1', [item.id, String(error.message).slice(0, 1000)]);
      console.error('[NEXUS][SCHEDULED ANNOUNCEMENT]', error.message);
    }
  }
}

export async function processSchedulers(client) {
  await processCalendarReminders(client);
  await processScheduledAnnouncements(client);
}

export async function processBotActionQueue(client) {
  for (let count = 0; count < 5; count++) {
    const c = await pool.connect();
    let job;
    try {
      await c.query('BEGIN');
      const picked = await c.query("SELECT * FROM bot_action_queue WHERE status='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1");
      if (!picked.rows.length) { await c.query('COMMIT'); break; }
      job = picked.rows[0];
      await c.query("UPDATE bot_action_queue SET status='running',started_at=now() WHERE id=$1", [job.id]);
      await c.query('COMMIT');
    } catch (error) { await c.query('ROLLBACK'); throw error; }
    finally { c.release(); }
    try {
      const guild = await client.guilds.fetch(job.guild_id);
      let result;
      if (job.action === 'backup.create') {
        const backup = await createBackup(guild, job.requested_by);
        result = { backupId: backup.id, checksum: backup.checksum, bytes: backup.bytes };
      } else if (job.action === 'backup.restore') {
        const backup = await getBackup(job.guild_id, job.payload.backupId);
        if (!backup) throw new Error('Backup no longer exists.');
        const restored = await restoreBackup(guild, backup, job.requested_by);
        result = { restoreRunId: restored.id, status: restored.status, report: restored.report };
      } else throw new Error(`Unsupported queued action: ${job.action}`);
      await pool.query("UPDATE bot_action_queue SET status='completed',result=$2::jsonb,finished_at=now() WHERE id=$1", [job.id, JSON.stringify(result)]);
    } catch (error) {
      await pool.query("UPDATE bot_action_queue SET status='failed',error=$2,finished_at=now() WHERE id=$1", [job.id, String(error.message).slice(0, 1000)]);
      console.error('[NEXUS][BOT ACTION QUEUE]', error);
    }
  }
}

let scheduledBackupRunning = false;
export async function processScheduledBackups(client) {
  if (scheduledBackupRunning) return;
  scheduledBackupRunning = true;
  try {
  const { rows } = await pool.query("SELECT guild_id,config FROM module_configs WHERE module_key='backups' AND enabled=true");
  for (const row of rows) {
    const config = row.config || {};
    if (config.scheduledEnabled !== true) continue;
    const intervalHours = Math.min(720, Math.max(1, Number(config.scheduleHours || 24)));
    const latest = await pool.query('SELECT max(created_at) AS created_at FROM server_backups WHERE guild_id=$1', [row.guild_id]);
    const last = latest.rows[0]?.created_at ? new Date(latest.rows[0].created_at).getTime() : 0;
    if (last && Date.now() - last < intervalHours * 3600000) continue;
    const guild = client.guilds.cache.get(row.guild_id);
    if (!guild) continue;
    try {
      await createBackup(guild, client.user.id);
      const retentionDays = Math.min(3650, Math.max(1, Number(config.retentionDays || 30)));
      const keep = Math.min(100, Math.max(1, Number(config.retentionCount || 20)));
      await pool.query(`DELETE FROM server_backups WHERE guild_id=$1 AND (id NOT IN
        (SELECT id FROM server_backups WHERE guild_id=$1 ORDER BY created_at DESC LIMIT $2)
        OR created_at < now()-($3 * interval '1 day'))`, [guild.id, keep, retentionDays]);
    } catch (error) { console.error(`[NEXUS][SCHEDULED BACKUP][${guild.id}]`, error.message); }
  }
  } finally { scheduledBackupRunning = false; }
}

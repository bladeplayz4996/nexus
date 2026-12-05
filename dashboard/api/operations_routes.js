import { Router } from 'express';
import { pool } from '../../database/pool.js';
import { requireAuth, manageableGuild } from './auth.js';

const router = Router({ mergeParams: true });
router.use(requireAuth);
const id = value => /^\d{17,20}$/.test(String(value || ''));
async function allowed(req, res, administrator = false) {
  if (!id(req.params.guildId)) { res.status(403).json({ error: 'You cannot manage this server or Nexus is not installed.' }); return false; }
  const guild = await manageableGuild(req, req.params.guildId);
  if (!guild) { res.status(403).json({ error: 'You cannot manage this server or Nexus is not installed.' }); return false; }
  if (administrator && (BigInt(guild.permissions) & (1n << 3n)) === 0n) { res.status(403).json({ error: 'Administrator permission is required for destructive restore operations.' }); return false; }
  return true;
}

router.get('/backups', async (req, res) => {
  if (!await allowed(req, res)) return;
  try {
    const { rows } = await pool.query('SELECT id,created_by,created_at,checksum,octet_length(snapshot::text) AS bytes FROM server_backups WHERE guild_id=$1 ORDER BY created_at DESC LIMIT 50', [req.params.guildId]);
    res.json(rows);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not load backups.' }); }
});
router.post('/backups', async (req, res) => {
  if (!await allowed(req, res)) return;
  try {
    const { rows } = await pool.query("INSERT INTO bot_action_queue(guild_id,requested_by,action,payload) VALUES($1,$2,'backup.create','{}'::jsonb) RETURNING id,status", [req.params.guildId, req.session.user.id]);
    res.status(202).json(rows[0]);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not queue backup creation.' }); }
});
router.post('/backups/:backupId/restore', async (req, res) => {
  if (!await allowed(req, res, true)) return;
  if (!/^\d+$/.test(req.params.backupId)) return res.status(400).json({ error: 'Invalid backup ID.' });
  try {
    const exists = await pool.query('SELECT 1 FROM server_backups WHERE guild_id=$1 AND id=$2', [req.params.guildId, req.params.backupId]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Backup not found.' });
    const { rows } = await pool.query("INSERT INTO bot_action_queue(guild_id,requested_by,action,payload) VALUES($1,$2,'backup.restore',$3::jsonb) RETURNING id,status", [req.params.guildId, req.session.user.id, JSON.stringify({ backupId: Number(req.params.backupId) })]);
    res.status(202).json(rows[0]);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not queue backup restore.' }); }
});
router.get('/jobs', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { rows } = await pool.query('SELECT id,action,status,result,error,created_at,started_at,finished_at FROM bot_action_queue WHERE guild_id=$1 ORDER BY created_at DESC LIMIT 50', [req.params.guildId]);
  res.json(rows);
});
router.get('/security', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { rows } = await pool.query('SELECT * FROM security_incidents WHERE guild_id=$1 ORDER BY created_at DESC LIMIT 100', [req.params.guildId]);
  res.json(rows);
});
router.get('/tickets', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { rows } = await pool.query('SELECT id,channel_id,opener_id,status,claimed_by,created_at,closed_at,reopened_at,last_activity_at FROM tickets WHERE guild_id=$1 ORDER BY created_at DESC LIMIT 100', [req.params.guildId]);
  res.json(rows);
});
router.get('/shop', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { rows } = await pool.query('SELECT id,name,description,price,stock,role_id,enabled FROM shop_items WHERE guild_id=$1 ORDER BY price,id', [req.params.guildId]);
  res.json(rows);
});
router.post('/shop', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { name, description = '', price, stock = null, roleId = null } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || typeof description !== 'string' || description.length > 500 || !Number.isSafeInteger(Number(price)) || Number(price) < 0 || (stock !== null && (!Number.isSafeInteger(Number(stock)) || Number(stock) < 0)) || (roleId !== null && !id(roleId))) return res.status(400).json({ error: 'Provide a valid name, description, non-negative price, optional stock and role ID.' });
  try {
    const { rows } = await pool.query('INSERT INTO shop_items(guild_id,name,description,price,stock,role_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(guild_id,name) DO UPDATE SET description=EXCLUDED.description,price=EXCLUDED.price,stock=EXCLUDED.stock,role_id=EXCLUDED.role_id,enabled=true RETURNING *', [req.params.guildId, name.trim(), description, Number(price), stock === null ? null : Number(stock), roleId]);
    res.status(201).json(rows[0]);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not save shop item.' }); }
});
router.delete('/shop/:itemId', async (req, res) => {
  if (!await allowed(req, res)) return;
  if (!/^\d+$/.test(req.params.itemId)) return res.status(400).json({ error: 'Invalid shop item ID.' });
  await pool.query('UPDATE shop_items SET enabled=false WHERE guild_id=$1 AND id=$2', [req.params.guildId, req.params.itemId]);
  res.status(204).end();
});
router.get('/announcements', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { rows } = await pool.query('SELECT id,channel_id,payload,send_at,sent_at,failed_at,error,created_at FROM scheduled_announcements WHERE guild_id=$1 ORDER BY send_at DESC LIMIT 100', [req.params.guildId]);
  res.json(rows);
});
router.post('/announcements', async (req, res) => {
  if (!await allowed(req, res)) return;
  const { channelId, payload, sendAt } = req.body || {};
  const date = new Date(sendAt);
  if (!id(channelId) || !payload || typeof payload !== 'object' || Array.isArray(payload) || JSON.stringify(payload).length > 12000 || !Number.isFinite(date.getTime()) || date.getTime() < Date.now() + 60000) return res.status(400).json({ error: 'Choose a valid channel, JSON message payload and time at least one minute in the future.' });
  try {
    const { rows } = await pool.query('INSERT INTO scheduled_announcements(guild_id,channel_id,payload,send_at,created_by) VALUES($1,$2,$3::jsonb,$4,$5) RETURNING *', [req.params.guildId, channelId, JSON.stringify(payload), date.toISOString(), req.session.user.id]);
    res.status(201).json(rows[0]);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not schedule announcement.' }); }
});
router.delete('/announcements/:announcementId', async (req, res) => {
  if (!await allowed(req, res)) return;
  if (!/^\d+$/.test(req.params.announcementId)) return res.status(400).json({ error: 'Invalid announcement ID.' });
  await pool.query('DELETE FROM scheduled_announcements WHERE guild_id=$1 AND id=$2 AND sent_at IS NULL', [req.params.guildId, req.params.announcementId]);
  res.status(204).end();
});

export default router;

import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { Archive, RefreshCw, ShieldAlert, Ticket, ShoppingBag, CalendarClock, Plus, Trash2, RotateCcw, Clock3, CheckCircle2 } from 'lucide-react';

const routes = {
  'Smart Backups & Restore': 'backups',
  'Anti-Nuke & Quarantine': 'security',
  Ticketing: 'tickets',
  'Shop & Role Picker Builder': 'shop',
  Announcements: 'announcements'
};
const icons = { backups: Archive, security: ShieldAlert, tickets: Ticket, shop: ShoppingBag, announcements: CalendarClock };

export default function OperationsStudio({ page, guild }) {
  const route = routes[page];
  const base = `/guilds/${guild.id}/operations`;
  const [rows, setRows] = useState([]), [jobs, setJobs] = useState([]), [busy, setBusy] = useState(false);
  const moduleKey = route === 'backups' ? 'backups' : route === 'security' ? 'antinuke' : route === 'tickets' ? 'tickets' : null;
  const [moduleEnabled, setModuleEnabled] = useState(false), [moduleConfig, setModuleConfig] = useState({});
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: '', description: '', price: '100', stock: '', roleId: '', channelId: '', sendAt: '', content: '' });
  const Icon = icons[route] || Archive;
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const data = await api(`${base}/${route}`); setRows(data);
      if (route === 'backups') setJobs(await api(`${base}/jobs`));
      if (moduleKey) { const module = await api(`/guilds/${guild.id}/modules/${moduleKey}`); setModuleEnabled(Boolean(module.enabled)); const config = module.config || {}; setModuleConfig({ ...config, supportRoleIds: Array.isArray(config.supportRoleIds) ? config.supportRoleIds.join(', ') : (config.supportRoleIds || ''), trustedUserIds: Array.isArray(config.trustedUserIds) ? config.trustedUserIds.join(', ') : (config.trustedUserIds || ''), trustedRoleIds: Array.isArray(config.trustedRoleIds) ? config.trustedRoleIds.join(', ') : (config.trustedRoleIds || '') }); }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [base, route, moduleKey, guild.id]);
  useEffect(() => { setRows([]); setJobs([]); setNotice(''); load(); }, [load]);
  const queueBackup = async () => {
    setBusy(true); setError('');
    try { const job = await api(`${base}/backups`, { method: 'POST', body: '{}' }); setNotice(`Backup job #${job.id} queued. Refresh to see its progress.`); setJobs(old => [job, ...old]); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const saveModule = async () => {
    if (!moduleKey) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const config = { ...moduleConfig };
      for (const key of ['supportRoleIds', 'trustedUserIds', 'trustedRoleIds']) if (typeof config[key] === 'string') config[key] = config[key].split(',').map(value => value.trim()).filter(Boolean);
      for (const key of ['actionLimit','windowSeconds','timeoutMinutes','scheduleHours','retentionDays','retentionCount','maxOpenTickets']) if (config[key] !== undefined && config[key] !== '') config[key] = Number(config[key]);
      const saved = await api(`/guilds/${guild.id}/modules/${moduleKey}`, { method: 'PUT', body: JSON.stringify({ enabled: moduleEnabled, config }) });
      setModuleEnabled(saved.enabled); setModuleConfig({ ...saved.config, supportRoleIds: Array.isArray(saved.config.supportRoleIds) ? saved.config.supportRoleIds.join(', ') : (saved.config.supportRoleIds || ''), trustedUserIds: Array.isArray(saved.config.trustedUserIds) ? saved.config.trustedUserIds.join(', ') : (saved.config.trustedUserIds || ''), trustedRoleIds: Array.isArray(saved.config.trustedRoleIds) ? saved.config.trustedRoleIds.join(', ') : (saved.config.trustedRoleIds || '') });
      setNotice(`${page} settings saved to PostgreSQL.`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const setModuleValue = (key, value) => setModuleConfig(old => ({ ...old, [key]: value }));
  const restore = async id => {
    if (!window.confirm(`Restore backup #${id}? This creates new roles, channels and assets. It does not delete current resources or restore messages.`)) return;
    setBusy(true); setError('');
    try { const job = await api(`${base}/backups/${id}/restore`, { method: 'POST', body: '{}' }); setNotice(`Restore job #${job.id} queued. Check job status below.`); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (route === 'shop') {
        await api(`${base}/shop`, { method: 'POST', body: JSON.stringify({ name: form.name, description: form.description, price: Number(form.price), stock: form.stock === '' ? null : Number(form.stock), roleId: form.roleId || null }) });
        setNotice('Shop item saved to PostgreSQL.');
      } else {
        const date = new Date(form.sendAt);
        await api(`${base}/announcements`, { method: 'POST', body: JSON.stringify({ channelId: form.channelId, sendAt: date.toISOString(), payload: { content: form.content, allowedMentions: { parse: [] } } }) });
        setNotice('Announcement scheduled. Nexus will send it when the bot scheduler reaches its send time.');
      }
      setForm(old => ({ ...old, name: '', description: '', content: '' })); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async id => {
    if (!window.confirm('Remove this saved item?')) return;
    setBusy(true); setError('');
    try { await api(`${base}/${route}/${id}`, { method: 'DELETE' }); await load(); setNotice('Item removed.'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <div className="content-manager">
    <div className="manager-intro"><div><div className="manager-icon"><Icon size={20}/></div><h2>{page}</h2><p>Operational tools for <b>{guild.name}</b>. Changes and activity are stored in PostgreSQL.</p></div><button className="secondary" onClick={load} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
    {error && <div className="alert">{error}</div>}{notice && <div className="success-note">{notice}</div>}
    {moduleKey && <div className="panel"><div className="panel-title">{page} module settings</div><div className="toggle-row"><div><b>Enable {page}</b><small>Server-specific feature switch</small></div><button className={`switch ${moduleEnabled ? 'on' : ''}`} onClick={() => setModuleEnabled(value => !value)}><span/></button></div>
      {route === 'backups' && <><label>Automatic backups<select value={String(moduleConfig.scheduledEnabled === true)} onChange={e => setModuleValue('scheduledEnabled', e.target.value === 'true')}><option value="false">Disabled</option><option value="true">Enabled</option></select></label><label>Backup interval (hours)<input type="number" min="1" max="720" value={moduleConfig.scheduleHours ?? 24} onChange={e => setModuleValue('scheduleHours', Number(e.target.value))}/></label><label>Retention days<input type="number" min="1" max="3650" value={moduleConfig.retentionDays ?? 30} onChange={e => setModuleValue('retentionDays', Number(e.target.value))}/></label><label>Maximum retained backups<input type="number" min="1" max="100" value={moduleConfig.retentionCount ?? 20} onChange={e => setModuleValue('retentionCount', Number(e.target.value))}/></label></>}
      {route === 'security' && <><label>Actions before response<input type="number" min="1" max="100" value={moduleConfig.actionLimit ?? 5} onChange={e => setModuleValue('actionLimit', Number(e.target.value))}/></label><label>Detection window (seconds)<input type="number" min="3" max="300" value={moduleConfig.windowSeconds ?? 10} onChange={e => setModuleValue('windowSeconds', Number(e.target.value))}/></label><label>Response<select value={moduleConfig.response ?? 'log'} onChange={e => setModuleValue('response', e.target.value)}><option value="log">Log only</option><option value="timeout">Timeout</option><option value="quarantine">Quarantine role</option><option value="kick">Kick</option><option value="ban">Ban</option></select></label><label>Timeout minutes<input type="number" min="1" max="40320" value={moduleConfig.timeoutMinutes ?? 10} onChange={e => setModuleValue('timeoutMinutes', Number(e.target.value))}/></label><label>Quarantine role ID<input value={moduleConfig.quarantineRoleId ?? ''} onChange={e => setModuleValue('quarantineRoleId', e.target.value)}/></label><label>Trusted user IDs (comma separated)<textarea rows="2" value={moduleConfig.trustedUserIds ?? ''} onChange={e => setModuleValue('trustedUserIds', e.target.value)}/></label><label>Trusted role IDs (comma separated)<textarea rows="2" value={moduleConfig.trustedRoleIds ?? ''} onChange={e => setModuleValue('trustedRoleIds', e.target.value)}/></label><label>Security log channel ID<input value={moduleConfig.logChannelId ?? ''} onChange={e => setModuleValue('logChannelId', e.target.value)}/></label></>}
      {route === 'tickets' && <><label>Ticket category ID<input value={moduleConfig.categoryId ?? ''} onChange={e => setModuleValue('categoryId', e.target.value)}/></label><label>Support role IDs (comma separated)<textarea rows="2" value={moduleConfig.supportRoleIds ?? ''} onChange={e => setModuleValue('supportRoleIds', e.target.value)}/></label><label>Transcript channel ID<input value={moduleConfig.transcriptChannelId ?? ''} onChange={e => setModuleValue('transcriptChannelId', e.target.value)}/></label><label>Maximum open tickets per member<input type="number" min="1" max="10" value={moduleConfig.maxOpenTickets ?? 1} onChange={e => setModuleValue('maxOpenTickets', Number(e.target.value))}/></label></>}
      <button onClick={saveModule} disabled={busy}>Save module settings</button>
    </div>}
    {route === 'backups' && <>
      <div className="panel"><div className="panel-title"><Archive size={16}/> Backup and restore</div><p className="hint">Create structural snapshots of server settings, roles, channels, overwrites, emojis and stickers. Restore creates new Discord resources; it cannot recreate old IDs, messages, webhooks, integrations or external app data.</p><button onClick={queueBackup} disabled={busy}><Plus size={15}/> Queue a new backup</button></div>
      <div className="panel"><div className="panel-title">Saved backups · {rows.length}</div>{rows.length ? rows.map(row => <div className="item-card" key={row.id}><div><b>Backup #{row.id}</b><small>{new Date(row.created_at).toLocaleString()} · {Number(row.bytes || 0).toLocaleString()} bytes · by {row.created_by}</small></div><button className="secondary" onClick={() => restore(row.id)} disabled={busy}><RotateCcw size={14}/> Restore</button></div>) : <p className="muted">No backups saved yet.</p>}</div>
      <div className="panel"><div className="panel-title"><Clock3 size={16}/> Bot action jobs</div>{jobs.length ? jobs.map(job => <div className="item-card" key={job.id}><div><b>#{job.id} · {job.action}</b><small>{job.status} · {job.error || JSON.stringify(job.result || {})}</small></div><span className={`pill ${job.status === 'completed' ? 'implemented' : 'planned'}`}>{job.status}</span></div>) : <p className="muted">No queued jobs.</p>}</div>
    </>}
    {route === 'security' && <div className="panel"><div className="panel-title"><ShieldAlert size={16}/> Security incidents · {rows.length}</div><p className="hint">Threshold monitoring is persisted across restarts. Automated responses depend on the configured policy, bot permissions and role hierarchy.</p>{rows.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Incident</th><th>Actor</th><th>Risk</th><th>Action</th><th>Time</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.incident_type}</td><td>{row.actor_id || '—'}</td><td>{row.risk_score}</td><td>{row.action_taken}</td><td>{new Date(row.created_at).toLocaleString()}</td></tr>)}</tbody></table></div> : <p className="muted">No security incidents recorded.</p>}</div>}
    {route === 'tickets' && <div className="panel"><div className="panel-title"><Ticket size={16}/> Ticket activity · {rows.length}</div><p className="hint">Ticket lifecycle includes open, claim, close, transcript persistence and reopen controls. Staff access is determined by configured support roles or Manage Channels permission.</p>{rows.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Ticket</th><th>Channel</th><th>Opener</th><th>Claimed by</th><th>Status</th><th>Created</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>#{row.id}</td><td>{row.channel_id}</td><td>{row.opener_id}</td><td>{row.claimed_by || '—'}</td><td>{row.status}</td><td>{new Date(row.created_at).toLocaleString()}</td></tr>)}</tbody></table></div> : <p className="muted">No tickets have been created yet.</p>}</div>}
    {route === 'shop' && <div className="manager-grid"><form className="panel form-panel" onSubmit={save}><div className="panel-title"><Plus size={16}/> Add or update shop item</div><label>Item name<input required maxLength="80" value={form.name} onChange={e => setForm(v => ({ ...v, name: e.target.value }))}/></label><label>Description<textarea rows="3" maxLength="500" value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))}/></label><label>Price<input type="number" min="0" step="1" required value={form.price} onChange={e => setForm(v => ({ ...v, price: e.target.value }))}/></label><label>Stock (blank = unlimited)<input type="number" min="0" step="1" value={form.stock} onChange={e => setForm(v => ({ ...v, stock: e.target.value }))}/></label><label>Reward role ID (optional)<input value={form.roleId} onChange={e => setForm(v => ({ ...v, roleId: e.target.value }))}/></label><button disabled={busy}><Plus size={15}/> Save shop item</button></form><div className="panel"><div className="panel-title"><ShoppingBag size={16}/> Shop inventory · {rows.length}</div>{rows.map(row => <div className="item-card" key={row.id}><div><b>#{row.id} · {row.name}</b><small>{row.price} coins · {row.stock === null ? 'Unlimited stock' : `${row.stock} in stock`} · {row.enabled ? 'Enabled' : 'Disabled'}</small></div><button className="icon-btn danger-icon" onClick={() => remove(row.id)} title="Disable item"><Trash2 size={15}/></button></div>)}</div></div>}
    {route === 'announcements' && <div className="manager-grid"><form className="panel form-panel" onSubmit={save}><div className="panel-title"><CalendarClock size={16}/> Schedule a message</div><label>Text channel ID<input required value={form.channelId} onChange={e => setForm(v => ({ ...v, channelId: e.target.value }))}/></label><label>Send date and time<input required type="datetime-local" value={form.sendAt} onChange={e => setForm(v => ({ ...v, sendAt: e.target.value }))}/></label><label>Message content<textarea required rows="7" maxLength="1900" value={form.content} onChange={e => setForm(v => ({ ...v, content: e.target.value }))}/></label><p className="hint">Mentions are disabled by default for scheduled messages. Use a Discord channel ID and a time at least one minute in the future.</p><button disabled={busy}><Plus size={15}/> Schedule announcement</button></form><div className="panel"><div className="panel-title">Scheduled announcements · {rows.length}</div>{rows.map(row => <div className="item-card" key={row.id}><div><b>#{row.id} · {row.sent_at ? 'Sent' : row.failed_at ? 'Failed' : 'Scheduled'}</b><small>{new Date(row.send_at).toLocaleString()} · {row.error || row.payload?.content}</small></div>{!row.sent_at && <button className="icon-btn danger-icon" onClick={() => remove(row.id)} title="Cancel"><Trash2 size={15}/></button>}</div>)}</div></div>}
    {route === 'announcements' && <div className="callout"><CheckCircle2 size={14}/> Scheduled delivery runs from the bot process. Keep the bot online at the scheduled time.</div>}
  </div>;
}

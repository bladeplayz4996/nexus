import { Router } from 'express';
import { pool } from '../../database/pool.js';
import { requireAuth, manageableGuild } from './auth.js';
import { normalizeFormQuestions } from '../../shared/forms.js';

const router = Router({ mergeParams:true });
router.use(requireAuth);
const idPattern = /^\d{17,20}$/;
const validGuild = async (req,res) => {
  if (!idPattern.test(req.params.guildId || '') || !await manageableGuild(req,req.params.guildId)) {
    res.status(403).json({error:'You cannot manage this server or Nexus is not installed.'});
    return false;
  }
  return true;
};
const cleanText = (value,max,label,required=true) => {
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max) throw new Error(`${label} must be ${required?'non-empty text':'text'} up to ${max} characters.`);
  return value.trim();
};
const parseId = value => { const id=String(value||''); if(!idPattern.test(id)) throw new Error('A valid Discord snowflake ID is required.'); return id; };

router.get('/forms', async (req,res) => {
  if(!await validGuild(req,res))return;
  try { const {rows}=await pool.query('SELECT id,name,description,questions,submission_channel_id,review_role_ids,enabled,created_at,updated_at FROM guild_forms WHERE guild_id=$1 ORDER BY updated_at DESC',[req.params.guildId]);res.json(rows); }
  catch(e){console.error(e);res.status(500).json({error:'Could not load forms.'});}
});
router.post('/forms', async (req,res) => {
  if(!await validGuild(req,res))return;
  try {
    const name=cleanText(req.body.name,64,'Form name');
    const description=cleanText(req.body.description||'',500,'Description',false);
    const normalized=normalizeFormQuestions(req.body.questions);
    const channelId=req.body.submissionChannelId?parseId(req.body.submissionChannelId):null;
    const roleIds=Array.isArray(req.body.reviewRoleIds)?req.body.reviewRoleIds.slice(0,20).map(parseId):[];
    const {rows}=await pool.query(`INSERT INTO guild_forms(guild_id,name,description,questions,submission_channel_id,review_role_ids,enabled,created_by)
      VALUES($1,$2,$3,$4::jsonb,$5,$6,true,$7)
      ON CONFLICT(guild_id,name) DO UPDATE SET description=EXCLUDED.description,questions=EXCLUDED.questions,submission_channel_id=EXCLUDED.submission_channel_id,review_role_ids=EXCLUDED.review_role_ids,enabled=true,updated_at=now()
      RETURNING id,name,description,questions,submission_channel_id,review_role_ids,enabled,updated_at`,[req.params.guildId,name,description,JSON.stringify(normalized),channelId,roleIds,req.session.user.id]);
    res.status(201).json(rows[0]);
  } catch(e){res.status(400).json({error:e.message});}
});
router.get('/forms/:id/submissions',async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid form ID.'});
  try{const {rows}=await pool.query('SELECT id,user_id,answers,status,reviewer_id,review_note,created_at,reviewed_at FROM form_submissions WHERE guild_id=$1 AND form_id=$2 ORDER BY created_at DESC LIMIT 100',[req.params.guildId,req.params.id]);res.json(rows);}
  catch(e){res.status(500).json({error:'Could not load form submissions.'});}
});
router.patch('/forms/:id/submissions/:submissionId',async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id)||!/^\d+$/.test(req.params.submissionId))return res.status(400).json({error:'Invalid submission ID.'});
  const status=req.body.status;
  if(!['approved','rejected'].includes(status))return res.status(400).json({error:'Status must be approved or rejected.'});
  const note=typeof req.body.note==='string'?req.body.note.slice(0,500):'';
  try{const {rows}=await pool.query('UPDATE form_submissions SET status=$4,reviewer_id=$5,review_note=$6,reviewed_at=now() WHERE guild_id=$1 AND form_id=$2 AND id=$3 RETURNING id,status,reviewer_id,review_note,reviewed_at',[req.params.guildId,req.params.id,req.params.submissionId,status,req.session.user.id,note]);if(!rows[0])return res.status(404).json({error:'Submission not found.'});res.json(rows[0]);}
  catch(e){res.status(500).json({error:'Could not review submission.'});}
});
router.delete('/forms/:id', async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid form ID.'});
  try{await pool.query('DELETE FROM guild_forms WHERE guild_id=$1 AND id=$2',[req.params.guildId,req.params.id]);res.status(204).end();}
  catch(e){res.status(500).json({error:'Could not delete form.'});}
});

router.get('/calendar', async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{const {rows}=await pool.query('SELECT id,title,description,starts_at,channel_id,reminder_minutes,announced_at,created_at FROM guild_calendar_events WHERE guild_id=$1 AND starts_at>now()-interval \'30 days\' ORDER BY starts_at LIMIT 100',[req.params.guildId]);res.json(rows);}
  catch(e){res.status(500).json({error:'Could not load calendar events.'});}
});
router.post('/calendar', async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{
    const title=cleanText(req.body.title,100,'Event title');
    const description=cleanText(req.body.description||'',1500,'Description',false);
    const start=new Date(req.body.startsAt);
    if(!Number.isFinite(start.getTime())||start.getTime()<Date.now()+60000)throw new Error('Choose an event time at least one minute in the future.');
    const channelId=req.body.channelId?parseId(req.body.channelId):null;
    const reminders=Array.isArray(req.body.reminderMinutes)?req.body.reminderMinutes.filter(n=>Number.isInteger(n)&&n>=0&&n<=10080).slice(0,5):[60,10];
    const {rows}=await pool.query('INSERT INTO guild_calendar_events(guild_id,title,description,starts_at,channel_id,reminder_minutes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[req.params.guildId,title,description,start.toISOString(),channelId,reminders,req.session.user.id]);
    for (const minutes of reminders) await pool.query('INSERT INTO calendar_event_reminders(event_id,reminder_minutes) VALUES($1,$2) ON CONFLICT DO NOTHING',[rows[0].id,minutes]);
    res.status(201).json(rows[0]);
  }catch(e){res.status(400).json({error:e.message});}
});
router.delete('/calendar/:id', async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid event ID.'});
  try{await pool.query('DELETE FROM guild_calendar_events WHERE guild_id=$1 AND id=$2',[req.params.guildId,req.params.id]);res.status(204).end();}
  catch(e){res.status(500).json({error:'Could not delete calendar event.'});}
});

router.get('/tags',async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{const {rows}=await pool.query('SELECT id,name,content,allowed_role_id,created_by,created_at FROM tags WHERE guild_id=$1 ORDER BY name',[req.params.guildId]);res.json(rows);}
  catch(e){res.status(500).json({error:'Could not load tags.'});}
});
router.post('/tags',async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{const name=cleanText(req.body.name,32,'Tag name').toLowerCase();if(!/^[a-z0-9_-]+$/.test(name))throw new Error('Tag names may use lowercase letters, numbers, underscores and hyphens.');const content=cleanText(req.body.content,1900,'Tag content');const roles=Array.isArray(req.body.allowedRoleIds)?req.body.allowedRoleIds:[];if(roles.length>1)throw new Error('The current tag command supports one allowed role.');const roleId=roles.length?parseId(roles[0]):null;const {rows}=await pool.query('INSERT INTO tags(guild_id,name,content,created_by,allowed_role_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(guild_id,name) DO UPDATE SET content=EXCLUDED.content,allowed_role_id=EXCLUDED.allowed_role_id RETURNING *',[req.params.guildId,name,content,req.session.user.id,roleId]);res.status(201).json(rows[0]);}
  catch(e){res.status(400).json({error:e.message});}
});
router.delete('/tags/:id',async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid tag ID.'});
  try{await pool.query('DELETE FROM tags WHERE guild_id=$1 AND id=$2',[req.params.guildId,req.params.id]);res.status(204).end();}
  catch(e){res.status(500).json({error:'Could not delete tag.'});}
});

router.get('/templates',async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{const {rows}=await pool.query('SELECT id,name,kind,payload,created_by,updated_at FROM message_templates WHERE guild_id=$1 ORDER BY updated_at DESC',[req.params.guildId]);res.json(rows);}
  catch(e){res.status(500).json({error:'Could not load templates.'});}
});
router.post('/templates',async(req,res)=>{
  if(!await validGuild(req,res))return;
  try{const name=cleanText(req.body.name,64,'Template name');const kind=req.body.kind||'embed';if(!['plain','embed'].includes(kind))throw new Error('Template kind must be plain or embed.');const payload=req.body.payload;if(!payload||typeof payload!=='object'||Array.isArray(payload)||JSON.stringify(payload).length>12000)throw new Error('Template payload must be a JSON object under 12,000 characters.');const {rows}=await pool.query('INSERT INTO message_templates(guild_id,name,kind,payload,created_by,updated_by) VALUES($1,$2,$3,$4::jsonb,$5,$5) ON CONFLICT(guild_id,name) DO UPDATE SET kind=EXCLUDED.kind,payload=EXCLUDED.payload,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING *',[req.params.guildId,name,kind,JSON.stringify(payload),req.session.user.id]);res.status(201).json(rows[0]);}
  catch(e){res.status(400).json({error:e.message});}
});
router.delete('/templates/:id',async(req,res)=>{
  if(!await validGuild(req,res))return;
  if(!/^\d+$/.test(req.params.id))return res.status(400).json({error:'Invalid template ID.'});
  try{await pool.query('DELETE FROM message_templates WHERE guild_id=$1 AND id=$2',[req.params.guildId,req.params.id]);res.status(204).end();}
  catch(e){res.status(500).json({error:'Could not delete template.'});}
});

export default router;

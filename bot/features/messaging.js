import { pool } from '../../database/pool.js';
import { getModuleConfig } from './config.js';
import { parseVariables } from '../global_addons/variable_parser.js';
export async function sendConfiguredMessage(guild, moduleKey, context={}) {
  const m=await getModuleConfig(guild.id,moduleKey); if(!m.enabled)return;
  if(m.config.channelId&&m.config.message){const channel=await guild.channels.fetch(m.config.channelId).catch(()=>null);if(channel?.isTextBased()){const content=parseVariables(m.config.message,{...context,guild,client:guild.client});await channel.send({content,allowedMentions:{parse:['users','roles'],repliedUser:false}});}}
  if(moduleKey==='welcome'&&m.config.dmEnabled&&context.user&&m.config.dmMessage){const dm=parseVariables(m.config.dmMessage,{...context,guild,client:guild.client});await context.user.send({content:dm,allowedMentions:{parse:[]}}).catch(()=>{});}
}
const responderCooldowns=new Map();
export async function handleAutoResponder(message) {
  const module=await getModuleConfig(message.guildId,'autoresponders');
  if(!module.enabled)return;
  const configured=Array.isArray(module.config?.rules)?module.config.rules:[];
  const {rows}=await pool.query('SELECT trigger,response,cooldown_seconds,allowed_role_id,channel_id FROM auto_responders WHERE guild_id=$1 AND enabled=true',[message.guildId]).catch(()=>({rows:[]}));
  const rules=[...configured,...rows];
  for(const r of rules){const trigger=String(r.trigger||'');if(!trigger)continue;if(r.channelId&&r.channelId!==message.channelId)continue;if(r.channel_id&&r.channel_id!==message.channelId)continue;const roleId=r.allowedRoleId||r.allowed_role_id;if(roleId&&!message.member?.roles.cache.has(roleId))continue;if(message.content.toLowerCase().includes(trigger.toLowerCase())){const seconds=Math.max(0,Number(r.cooldownSeconds??r.cooldown_seconds??3));const key=`${message.guildId}:${message.author.id}:${trigger.toLowerCase()}`;if((responderCooldowns.get(key)||0)>Date.now())break;responderCooldowns.set(key,Date.now()+seconds*1000);await message.reply({content:parseVariables(r.response,{user:message.author,guild:message.guild,channel:message.channel,client:message.client}),allowedMentions:{parse:[]}});break;}}
}
export async function addAutoResponder(guildId,trigger,response,channelId=null){return (await pool.query('INSERT INTO auto_responders(guild_id,trigger,response,channel_id) VALUES($1,$2,$3,$4) ON CONFLICT(guild_id,trigger) DO UPDATE SET response=EXCLUDED.response,channel_id=EXCLUDED.channel_id,enabled=true RETURNING *',[guildId,trigger,response,channelId])).rows[0];}

export async function handleSticky(message){
  const mod=await getModuleConfig(message.guildId,'sticky');
  if(!mod.enabled)return;
  if(mod.enabled&&mod.config.channelId===message.channelId&&mod.config.message){
    const {rows}=await pool.query('SELECT id,last_message_id FROM sticky_messages WHERE guild_id=$1 AND channel_id=$2',[message.guildId,message.channelId]);
    if(rows[0]?.last_message_id)await message.channel.messages.delete(rows[0].last_message_id).catch(()=>{});
    const sent=await message.channel.send(mod.config.message);
    if(rows[0])await pool.query('UPDATE sticky_messages SET content=$2,last_message_id=$3,enabled=true WHERE id=$1',[rows[0].id,mod.config.message,sent.id]);
    else await pool.query('INSERT INTO sticky_messages(guild_id,channel_id,content,last_message_id) VALUES($1,$2,$3,$4)',[message.guildId,message.channelId,mod.config.message,sent.id]);
  }
  const {rows}=await pool.query('SELECT id,content,last_message_id FROM sticky_messages WHERE guild_id=$1 AND channel_id=$2 AND enabled=true',[message.guildId,message.channelId]).catch(()=>({rows:[]}));
  for(const r of rows){if(mod.enabled&&mod.config.channelId===message.channelId)continue;if(r.last_message_id)await message.channel.messages.delete(r.last_message_id).catch(()=>{});const sent=await message.channel.send(r.content);await pool.query('UPDATE sticky_messages SET last_message_id=$2 WHERE id=$1',[r.id,sent.id]);}
}

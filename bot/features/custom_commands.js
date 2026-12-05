import { pool } from '../../database/pool.js';
import { parseVariables } from '../global_addons/variable_parser.js';
import { getGuildConfig, getModuleConfig } from './config.js';
const cooldowns=new Map();
export async function addCustomCommand(guildId,trigger,response,actorId){if(!/^[a-z0-9_-]{2,32}$/i.test(trigger))throw new Error('Trigger must be 2–32 letters, numbers, _ or -.');await pool.query('INSERT INTO custom_commands(guild_id,trigger,response) VALUES($1,$2,$3) ON CONFLICT(guild_id,trigger) DO UPDATE SET response=EXCLUDED.response,enabled=true',[guildId,trigger.toLowerCase(),response]);}
export async function runCustomCommand(message){
 const mod=await getModuleConfig(message.guildId,'customcommands');if(!mod.enabled)return;
 const guildConfig=await getGuildConfig(message.guildId);const prefix=String(guildConfig.prefix||'!');if(!message.content.startsWith(prefix))return;
 const parts=message.content.slice(prefix.length).trim().split(/\s+/);const trigger=(parts.shift()||'').toLowerCase();if(!trigger)return;const args=parts.join(' ');
 const {rows}=await pool.query('SELECT * FROM custom_commands WHERE guild_id=$1 AND trigger=$2 AND enabled=true',[message.guildId,trigger]);
 const configured=Array.isArray(mod.config?.rules)?mod.config.rules.find(x=>String(x.trigger||'').toLowerCase()===trigger):null;
 const c=rows[0]||configured;if(!c)return;const channelId=c.channelId||c.channel_id,roleId=c.allowedRoleId||c.allowed_role_id;if(channelId&&channelId!==message.channelId)return;if(roleId&&!message.member.roles.cache.has(roleId))return;
 const cooldown=Math.max(0,Number(c.cooldownSeconds??c.cooldown_seconds??3));const key=`${message.guildId}:${message.author.id}:${trigger}`;if((cooldowns.get(key)||0)>Date.now())return;cooldowns.set(key,Date.now()+cooldown*1000);
 await message.reply({content:parseVariables(c.response,{user:message.author,guild:message.guild,channel:message.channel,client:message.client,args}),allowedMentions:{parse:[]}});
}
export async function addTag(guildId,name,content,actorId){return (await pool.query('INSERT INTO tags(guild_id,name,content,created_by) VALUES($1,$2,$3,$4) ON CONFLICT(guild_id,name) DO UPDATE SET content=EXCLUDED.content RETURNING *',[guildId,name.toLowerCase(),content,actorId])).rows[0];}
export async function sendTag(message,name){const {rows}=await pool.query('SELECT content FROM tags WHERE guild_id=$1 AND name=$2',[message.guildId,name.toLowerCase()]);if(rows[0])await message.reply({content:parseVariables(rows[0].content,{user:message.author,guild:message.guild,channel:message.channel,client:message.client}),allowedMentions:{parse:[]}});}

export async function deleteCustomCommand(guildId,trigger){await pool.query('DELETE FROM custom_commands WHERE guild_id=$1 AND trigger=$2',[guildId,trigger.toLowerCase()]);}

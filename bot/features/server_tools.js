import { ChannelType } from 'discord.js';
import { pool } from '../../database/pool.js';
import { getModuleConfig } from './config.js';
import { createCase } from './moderation.js';
export async function savePersistentRoles(member){const cfg=await getModuleConfig(member.guild.id,'persistentroles');if(!cfg.enabled)return;const ids=member.roles.cache.filter(r=>r.id!==member.guild.id&&!r.managed).map(r=>r.id);await pool.query('DELETE FROM persistent_member_roles WHERE guild_id=$1 AND user_id=$2',[member.guild.id,member.id]);for(const id of ids)await pool.query('INSERT INTO persistent_member_roles(guild_id,user_id,role_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[member.guild.id,member.id,id]);}
export async function restorePersistentRoles(member){const cfg=await getModuleConfig(member.guild.id,'persistentroles');if(!cfg.enabled)return;const {rows}=await pool.query('SELECT role_id FROM persistent_member_roles WHERE guild_id=$1 AND user_id=$2',[member.guild.id,member.id]);const roles=rows.map(r=>r.role_id).filter(id=>member.guild.roles.cache.get(id)?.editable);if(roles.length)await member.roles.add(roles,'Nexus persistent role restore').catch(()=>{});}
export async function applyAutoNick(member){const cfg=await getModuleConfig(member.guild.id,'autonicks');if(!cfg.enabled||!cfg.config.template)return;const raw=cfg.config.template.replaceAll('{username}',member.user.username).replaceAll('{tag}',member.user.tag||member.user.username);const nickname=cfg.config.sanitize===false?raw:raw.replace(/[^\p{L}\p{N} _.-]/gu,'').trim();if(nickname&&nickname!==member.nickname&&member.manageable)await member.setNickname(nickname.slice(0,32),'Nexus auto nickname').catch(()=>{});}
export async function handleHoneypot(message){const cfg=await getModuleConfig(message.guildId,'honeypot');if(!cfg.enabled||!cfg.config.channelId||message.channelId!==cfg.config.channelId)return false;await message.delete().catch(()=>{});const reason='Honeypot channel triggered';await createCase({guildId:message.guildId,targetId:message.author.id,moderatorId:message.client.user.id,action:'honeypot',reason});const member=message.member;if(cfg.config.action==='ban'&&member?.bannable)await member.ban({reason:`Nexus honeypot: ${reason}`}).catch(()=>{});else if(cfg.config.action==='kick'&&member?.kickable)await member.kick(`Nexus honeypot: ${reason}`).catch(()=>{});else if(member?.moderatable)await member.timeout(Math.min(Number(cfg.config.timeoutMinutes||10),40320)*60000,`Nexus honeypot: ${reason}`).catch(()=>{});return true;}
export async function updateStatsChannels(guild){const cfg=await getModuleConfig(guild.id,'statisticschannels');if(!cfg.enabled)return;const tasks=[];if(cfg.config.memberChannelId){const ch=await guild.channels.fetch(cfg.config.memberChannelId).catch(()=>null);if(ch)tasks.push(ch.setName((cfg.config.memberNameTemplate||`Members: ${guild.memberCount}`).replaceAll('{count}',String(guild.memberCount)).slice(0,100)).catch(()=>{}));}if(cfg.config.boostChannelId){const ch=await guild.channels.fetch(cfg.config.boostChannelId).catch(()=>null);if(ch)tasks.push(ch.setName((cfg.config.boostNameTemplate||`Boosts: ${guild.premiumSubscriptionCount||0}`).replaceAll('{count}',String(guild.premiumSubscriptionCount||0)).slice(0,100)).catch(()=>{}));}await Promise.all(tasks);}
export async function handleVoiceText(oldState,newState){
 const guild=newState.guild||oldState.guild;const cfg=await getModuleConfig(guild.id,'voicetext');if(!cfg.enabled)return;
 const channels=[...new Set([oldState.channel,newState.channel].filter(ch=>ch?.type===ChannelType.GuildVoice))];
 for(const voice of channels){
  const existing=(await pool.query('SELECT text_channel_id FROM voice_text_links WHERE guild_id=$1 AND voice_channel_id=$2',[guild.id,voice.id])).rows[0];
  if(voice.members.size>0&&!existing){
   const overwrites=voice.permissionOverwrites.cache.map(o=>({id:o.id,allow:o.allow.bitfield,deny:o.deny.bitfield,type:o.type}));
   const text=await guild.channels.create({name:((cfg.config.namePrefix||'text-')+voice.name).slice(0,100),type:ChannelType.GuildText,parent:voice.parentId,permissionOverwrites:overwrites,reason:'Nexus voice-text link'});
   await pool.query('INSERT INTO voice_text_links(guild_id,voice_channel_id,text_channel_id) VALUES($1,$2,$3) ON CONFLICT(guild_id,voice_channel_id) DO NOTHING',[guild.id,voice.id,text.id]);
  }else if(voice.members.size===0&&existing){
   await guild.channels.delete(existing.text_channel_id,'Nexus voice channel is empty').catch(()=>{});
   await pool.query('DELETE FROM voice_text_links WHERE guild_id=$1 AND voice_channel_id=$2',[guild.id,voice.id]);
  }
 }
}

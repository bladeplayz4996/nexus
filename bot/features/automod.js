import { getModuleConfig } from './config.js';
import { createCase } from './moderation.js';
const recent=new Map();
export async function inspectMessage(message){if(!message.guild||message.author.bot||!message.member)return;const m=await getModuleConfig(message.guildId,'automod');if(!m.enabled)return;const c=m.config||{};const reasons=[];
 if(c.blockEveryone&&message.mentions.everyone)reasons.push('Mass mention');
 if(c.blockInvites&&/(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(message.content))reasons.push('Discord invite link');
 if(c.blockLinks&&/https?:\/\//i.test(message.content))reasons.push('Links are not allowed');
 if(c.maxMentions&&message.mentions.users.size+message.mentions.roles.size>Number(c.maxMentions))reasons.push('Mention spam');
 if(c.maxCaps&&message.content.length>=Number(c.minCapsLength||12)){const letters=message.content.replace(/[^a-z]/gi,'');const caps=[...letters].filter(x=>x===x.toUpperCase()).length;if(letters.length&&caps/letters.length>Number(c.maxCaps)/100)reasons.push('Excessive caps');}
 const key=`${message.guildId}:${message.author.id}`;const prev=recent.get(key)||[];const now=Date.now();const next=[...prev.filter(x=>now-x<10000),now];recent.set(key,next);if(c.maxMessagesPer10s&&next.length>Number(c.maxMessagesPer10s))reasons.push('Message spam');
 if(!reasons.length)return false;await message.delete().catch(()=>{});const reason=reasons.join(', ');await createCase({guildId:message.guildId,targetId:message.author.id,moderatorId:message.client.user.id,action:'automod_delete',reason});if(c.timeoutMinutes>0&&message.member.moderatable)await message.member.timeout(Math.min(Number(c.timeoutMinutes),40320)*60000,`Nexus automod: ${reason}`).catch(()=>{});
 if(c.logChannelId){const ch=await message.guild.channels.fetch(c.logChannelId).catch(()=>null);if(ch?.isTextBased())await ch.send(`🛡️ **Nexus Automod** removed a message from <@${message.author.id}> in <#${message.channelId}>. Reason: ${reason}`).catch(()=>{});}
 return true;
}

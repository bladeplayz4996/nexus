import 'dotenv/config';
import { Client, GatewayIntentBits, Partials, Events } from 'discord.js';
import { handleCommand } from './commands/handlers.js';
import { logger, reportError } from './global_addons/error_logger.js';
import { addXp } from './features/leveling.js';
import { assignAutoroles, expireTemporaryRoles, handleReactionRole } from './features/roles.js';
import { sendConfiguredMessage, handleAutoResponder, handleSticky } from './features/messaging.js';
import { inspectMessage } from './features/automod.js';
import { runCustomCommand } from './features/custom_commands.js';
import { openTicket, closeTicket, claimTicket, reopenTicket } from './features/tickets.js';
import { enterGiveaway, finishDueGiveaways } from './features/giveaways.js';
import { monitorAuditEntry, cleanupSecurityWindows } from './features/security.js';
import { processSchedulers, processBotActionQueue, processScheduledBackups } from './features/scheduler.js';
import { handleGameButton, expireGameSessions } from './features/games.js';
import { handleStarboard, handleAntiRaid, handleAutoThread, handleTemporaryVoice, handleBirthdayDaily, logGuildEvent } from './features/engagement.js';
import { beginVerification, openVerificationModal, completeVerification, expireVerificationChallenges } from './features/verification.js';
import { submitFormModal } from './features/forms.js';
import { pollSocialFeeds } from './features/social_feeds.js';
import { savePersistentRoles, restorePersistentRoles, applyAutoNick, handleHoneypot, updateStatsChannels, handleVoiceText } from './features/server_tools.js';
if (!process.env.DISCORD_TOKEN) throw new Error('DISCORD_TOKEN is missing. Copy .env.example to .env.');
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildModeration, GatewayIntentBits.GuildVoiceStates],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember]
});
client.once(Events.ClientReady, c => {
  logger.info(`Online as ${c.user.tag} • ${c.guilds.cache.size} servers`);
  c.user.setActivity(process.env.BOT_STATUS || 'One Bot. Complete Server Management.');
});
client.on(Events.InteractionCreate, async i => {
  try {
    if (i.isChatInputCommand()) return await handleCommand(i);
    if (i.isModalSubmit() && i.customId.startsWith('nexus:form:submit:')) return await submitFormModal(i);
    if (i.isModalSubmit() && i.customId.startsWith('nexus:verify:submit:')) return await completeVerification(i, i.customId.split(':')[3]);
    if (i.isButton()) {
      if (i.customId === 'nexus:ticket:create') return await openTicket(i);
      if (i.customId === 'nexus:verify') return await beginVerification(i);
      if (i.customId.startsWith('nexus:verify:answer:')) return await openVerificationModal(i, i.customId.split(':')[3]);
      if (i.customId === 'nexus:ticket:claim') return await claimTicket(i);
      if (i.customId === 'nexus:ticket:close') return await closeTicket(i);
      if (i.customId === 'nexus:ticket:reopen') return await reopenTicket(i);
      if (i.customId.startsWith('nexus:giveaway:')) return await enterGiveaway(i, i.customId.split(':')[2]);
      if (i.customId.startsWith('nexus:game:')) return await handleGameButton(i);
    }
  } catch (e) { reportError(e, 'interaction'); if (!i.replied && !i.deferred) await i.reply({content:'Nexus could not complete this interaction.',ephemeral:true}).catch(()=>{}); }
});
const xpCooldown = new Map();
client.on(Events.MessageCreate, async m => {
  if (!m.guild || m.author.bot || !m.content.trim()) return;
  try {
    if (await handleHoneypot(m)) return;
    if (await inspectMessage(m)) return;
    await handleAutoResponder(m);
    await runCustomCommand(m);
    await handleSticky(m);
    await handleAutoThread(m);
    const leveling = await (await import('./features/config.js')).getModuleConfig(m.guild.id, 'leveling');
    if (leveling.enabled) {
      const key = `${m.guild.id}:${m.author.id}`;
      const cooldown = Math.max(1, Number(leveling.config.cooldownSeconds || 60)) * 1000;
      if (!xpCooldown.has(key)) {
        xpCooldown.set(key, Date.now());
        const min = Math.max(0, Number(leveling.config.xpMin ?? 15));
        const max = Math.max(min, Number(leveling.config.xpMax ?? 25));
        const amount = min + Math.floor(Math.random() * (max - min + 1));
        const result = await addXp(m.guild.id, m.author.id, amount);
        if (result.levelledUp) {
          const channel = leveling.config.channelId ? await m.guild.channels.fetch(leveling.config.channelId).catch(()=>null) : m.channel;
          if (channel?.isTextBased()) await channel.send((leveling.config.message || '🎉 {user.mention} reached **level {level}**!').replaceAll('{user.mention}',m.author.toString()).replaceAll('{level}',String(result.level))).catch(()=>{});
        }
        const timer=setTimeout(()=>xpCooldown.delete(key),cooldown);timer.unref?.();
      }
    }
  } catch (e) { reportError(e, 'message pipeline'); }
});
client.on(Events.GuildMemberAdd, async member => {
  try { await assignAutoroles(member); await restorePersistentRoles(member); await applyAutoNick(member); await handleAntiRaid(member); await sendConfiguredMessage(member.guild,'welcome',{user:member.user}); await logGuildEvent(member.guild,'Member joined',null,member.id); await updateStatsChannels(member.guild); }
  catch(e){reportError(e,'member join');}
});
client.on(Events.GuildMemberRemove, async member => { try { await savePersistentRoles(member); await sendConfiguredMessage(member.guild,'leave',{user:member.user}); await logGuildEvent(member.guild,'Member left',null,member.id); await updateStatsChannels(member.guild); } catch(e){reportError(e,'member leave');} });
client.on(Events.GuildMemberUpdate, async (_old, member) => { try { await applyAutoNick(member); if(member.premiumSinceTimestamp && !_old.premiumSinceTimestamp) await sendConfiguredMessage(member.guild,'boost',{user:member.user}); } catch(e){reportError(e,'member update');} });
client.on(Events.MessageReactionAdd, async (reaction,user) => { try { if(reaction.partial)await reaction.fetch(); await handleReactionRole(reaction,user,true); await handleStarboard(reaction,user); } catch(e){reportError(e,'reaction role add');} });
client.on(Events.MessageReactionRemove, async (reaction,user) => { try { if(reaction.partial)await reaction.fetch(); await handleReactionRole(reaction,user,false); } catch(e){reportError(e,'reaction role remove');} });
client.on(Events.VoiceStateUpdate, async (oldState,newState)=>{try{await handleTemporaryVoice(oldState,newState);await handleVoiceText(oldState,newState);}catch(e){reportError(e,'temporary voice');}});
client.on(Events.MessageDelete, async m=>{try{if(m.guild)await logGuildEvent(m.guild,'Message deleted',null,m.author?.id,{channelId:m.channelId,content:m.content?.slice(0,500)});}catch(e){reportError(e,'message delete log');}});
client.on(Events.MessageUpdate, async (before,after)=>{try{if(after.guild&&before.content!==after.content)await logGuildEvent(after.guild,'Message edited',null,after.author?.id,{channelId:after.channelId,before:before.content?.slice(0,300),after:after.content?.slice(0,300)});}catch(e){reportError(e,'message edit log');}});
client.on(Events.GuildAuditLogEntryCreate, async (entry,guild) => { try { await monitorAuditEntry(entry,guild); } catch(e) { reportError(e,'anti-nuke audit monitor'); } });
client.on(Events.GuildCreate,g=>logger.info(`Added to ${g.name} (${g.id})`));
client.on(Events.GuildDelete,g=>logger.warn(`Removed from ${g.name} (${g.id})`));
client.on(Events.Error,e=>reportError(e,'discord client'));
process.on('unhandledRejection',e=>reportError(e,'unhandled rejection'));
const maintenance=setInterval(async()=>{try{await expireTemporaryRoles(client);await finishDueGiveaways(client);await handleBirthdayDaily(client);await pollSocialFeeds(client);}catch(e){reportError(e,'scheduled maintenance');}},300000);maintenance.unref?.();
const scheduler=setInterval(async()=>{try{await processSchedulers(client);await processBotActionQueue(client);await processScheduledBackups(client);await expireVerificationChallenges();await cleanupSecurityWindows();await expireGameSessions();}catch(e){reportError(e,'workflow scheduler');}},30000);scheduler.unref?.();
let stopping=false;
async function shutdown(signal){if(stopping)return;stopping=true;logger.info(`Shutting down (${signal})`);clearInterval(maintenance);clearInterval(scheduler);client.destroy();process.exit(0);}
process.once('SIGINT',()=>shutdown('SIGINT'));process.once('SIGTERM',()=>shutdown('SIGTERM'));
await client.login(process.env.DISCORD_TOKEN);

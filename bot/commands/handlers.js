import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { canModerate } from '../global_addons/permission_guard.js';
import { createCase, addWarning, getWarnings, getCase } from '../features/moderation.js';
import { getRank, setXp, leaderboard, xpForLevel } from '../features/leveling.js';
import { getAccount, earn, earnWithCooldown, dailyReward, deposit, withdraw, transfer, economyLeaderboard, listShop, buyItem, addShopItem, listInventory, adminAdjust, formatCurrency, playEarningGame, playSlots, playBet, robMember } from '../features/economy.js';
import { createTicketPanel } from '../features/tickets.js';
import { startGiveaway } from '../features/giveaways.js';
import { createBackup, listBackups, getBackup, restoreBackup } from '../features/backups.js';
import { addTemporaryRole } from '../features/roles.js';
import { addTag, addCustomCommand, deleteCustomCommand } from '../features/custom_commands.js';
import { getModuleConfig } from '../features/config.js';
import { addReactionRole } from '../features/roles.js';
import { postVerificationPanel } from '../features/verification.js';
import { addFeedSubscription } from '../features/social_feeds.js';
import { getJoke, getMeme, getAnimalImage, chooseRandom, rollDice } from '../features/fun_media.js';
import { checkCooldown } from '../global_addons/cooldown_manager.js';
import { parseVariables } from '../global_addons/variable_parser.js';
import { showFormModal } from '../features/forms.js';
import { startRps, startTicTacToe, startConnectFour, startTrivia, startWordGuess, guessWord, truthOrDare } from '../features/games.js';
const safe = value => String(value || 'No reason provided').slice(0, 500);
const requireModule = async (guildId,key) => (await getModuleConfig(guildId,key)).enabled;
const hasPermission = (i,p) => Boolean(i.memberPermissions?.has(p) || i.memberPermissions?.has(PermissionFlagsBits.Administrator));
async function canAssignRole(i,role){const actor=await i.guild.members.fetch(i.user.id);const bot=i.guild.members.me;return Boolean(role?.editable&&bot&&role.position<bot.roles.highest.position&&(actor.id===i.guild.ownerId||role.position<actor.roles.highest.position));}

export async function handleCommand(i) {
  const name = i.commandName;
  try {
    if (['joke','meme','cat','dog','8ball','coinflip','roll','choose','love'].includes(name)) {
      const cooldown = checkCooldown(`${i.guildId || 'dm'}:${i.user.id}:${name}`, 5000);
      if (!cooldown.allowed) return i.reply({content:`⏳ Please wait ${Math.ceil(cooldown.remainingMs/1000)}s before using this command again.`,ephemeral:true});
    }
    if (name === 'apply') { if(!await requireModule(i.guildId,'forms'))return i.reply({content:'Forms are disabled in this server.',ephemeral:true});return showFormModal(i,i.options.getString('form')); }
    if (name === 'joke') return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('😂 NEXUS JOKE TIME').setDescription(await getJoke()).setFooter({text:'NEXUS • Clean Fun'})] });
    if (name === 'meme') { const meme=await getMeme();const embed=new EmbedBuilder().setColor(0x8b5cf6).setTitle(meme.title).setImage(meme.image).setFooter({text:'NEXUS • Wholesome Meme'});if(meme.permalink)embed.setURL(meme.permalink);return i.reply({embeds:[embed]}); }
    if (name === 'cat' || name === 'dog') { const url=await getAnimalImage(name);return i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(name==='cat'?'🐱 Random Cat':'🐶 Random Dog').setImage(url).setFooter({text:'NEXUS • Fun Media'})]}); }
    if (name === '8ball') { const answers=['It is certain.','Without a doubt.','Most likely.','Outlook is good.','Ask again later.','Cannot predict that now.','Probably not.','Very doubtful.'];return i.reply({content:`🎱 **${answers[Math.floor(Math.random()*answers.length)]}**`,ephemeral:true}); }
    if (name === 'coinflip') return i.reply({content:`🪙 The coin landed on **${Math.random()<0.5?'Heads':'Tails'}**!`});
    if (name === 'roll') { const result=rollDice(i.options.getInteger('sides')||6,i.options.getInteger('count')||1);return i.reply({content:`🎲 Rolls: **${result.rolls.join(', ')}**
Total: **${result.total}**`}); }
    if (name === 'choose') return i.reply({content:`🤔 Nexus chooses: **${chooseRandom(i.options.getString('options').split(','))}**`});
    if (name === 'love') { const a=i.options.getString('first').trim(),b=i.options.getString('second').trim();let hash=0;for(const ch of `${a.toLowerCase()}♥${b.toLowerCase()}`)hash=(hash*31+ch.charCodeAt(0))>>>0;const score=hash%101;return i.reply({embeds:[new EmbedBuilder().setColor(0xec4899).setTitle('💜 NEXUS LOVE CALCULATOR').setDescription(`**${a} + ${b}**

${'💗'.repeat(Math.max(1,Math.round(score/20)))}
**${score}% compatibility**

Just for fun — not a real compatibility test.`)]}); }
    if (['rps','tictactoe','connect4','trivia','wordguess','guess','td'].includes(name) && !i.guildId) return i.reply({ content: 'Nexus mini-games are available inside a server.', ephemeral: true });
    if (name === 'rps') return startRps(i);
    if (name === 'tictactoe') return startTicTacToe(i, i.options.getUser('user'));
    if (name === 'connect4') return startConnectFour(i, i.options.getUser('user'));
    if (name === 'trivia') return startTrivia(i);
    if (name === 'wordguess') return startWordGuess(i);
    if (name === 'guess') return guessWord(i, i.options.getString('letter'));
    if (name === 'td') { const result=truthOrDare(); return i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(`🎭 NEXUS ${result.type.toUpperCase()}`).setDescription(result.prompt).setFooter({text:'Keep it kind, safe and community-friendly.'})]}); }
    if (name === 'ping') return i.reply({ content: `🏓 Pong! Gateway: ${Math.round(i.client.ws.ping)}ms`, ephemeral: true });
    if (name === 'help') return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('✦ NEXUS COMMANDS').setDescription('**Moderation** · `/ban` `/softban` `/kick` `/timeout` `/unban` `/warn` `/warnings` `/case` `/purge` `/slowmode`\n**Engagement** · `/rank` `/leaderboard` `/addxp` `/removexp` `/setlevel` `/birthday`\n**Economy** · `/balance` `/daily` `/work` `/crime` `/hunt` `/fish` `/rob` `/slots` `/bet` `/deposit` `/withdraw` `/pay` `/shop` `/buy` `/richest` `/inventory`\n**Server tools** · `/apply` `/ticketpanel` `/giveaway` `/backup` `/backup-list` `/backup-restore` `/temp-role` `/reactionrole` `/verificationpanel` `/feedadd` `/customcommand` `/deletecustomcommand` `/addtag` `/tag`\n**Utilities** · `/ping` `/serverinfo` `/userinfo` `/joke` `/meme` `/cat` `/dog` `/8ball` `/coinflip` `/roll` `/choose` `/love` `/rps` `/tictactoe` `/connect4` `/trivia` `/wordguess` `/guess` `/td`\n\nEnable each supported module in the Nexus dashboard before using its commands. Some advanced roadmap modules are still in development.').setFooter({ text: 'NEXUS • One Bot. Complete Server Management.' })], ephemeral: true });
    if (name === 'serverinfo') {
      const g = i.guild;
      const e = new EmbedBuilder().setColor(0x8b5cf6).setTitle(`🏠 ${g.name}`); if(g.iconURL())e.setThumbnail(g.iconURL()); e.addFields(
        { name: 'Members', value: String(g.memberCount), inline: true },
        { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
        { name: 'Boosts', value: String(g.premiumSubscriptionCount || 0), inline: true }, { name: 'ID', value: g.id });
      return i.reply({ embeds: [e] });
    }
    if (name === 'userinfo') {
      const u = i.options.getUser('user') || i.user;
      const m = await i.guild.members.fetch(u.id).catch(() => null);
      const e = new EmbedBuilder().setColor(0x8b5cf6).setTitle(`👤 ${u.username}`).setThumbnail(u.displayAvatarURL()).addFields(
        { name: 'User ID', value: u.id }, { name: 'Created', value: `<t:${Math.floor(u.createdTimestamp / 1000)}:R>`, inline: true },
        { name: 'Joined', value: m?.joinedTimestamp ? `<t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true });
      return i.reply({ embeds: [e] });
    }
    if (['ban', 'kick', 'timeout', 'warn', 'softban'].includes(name)) {
      const user = i.options.getUser('user');
      const reason = safe(i.options.getString('reason'));
      const target = await i.guild.members.fetch(user.id).catch(() => null);
      if (!target) return i.reply({ content: 'That member is not in this server.', ephemeral: true });
      const error = await canModerate(i, target);
      if (error) return i.reply({ content: error, ephemeral: true });
      let action = name;
      if (name === 'ban' || name === 'softban') {
        if (!i.memberPermissions.has(PermissionFlagsBits.BanMembers)) return i.reply({ content: 'You need Ban Members permission.', ephemeral: true });
        await target.ban({ reason: `${reason} | Moderator: ${i.user.tag}`, deleteMessageSeconds: name === 'softban' ? 604800 : 0 });
        if(name==='softban') await i.guild.members.unban(user.id,`Softban complete: ${reason}`);
      }
      if (name === 'kick') {
        if (!i.memberPermissions.has(PermissionFlagsBits.KickMembers)) return i.reply({ content: 'You need Kick Members permission.', ephemeral: true });
        await target.kick(`${reason} | Moderator: ${i.user.tag}`);
      }
      if (name === 'timeout') {
        const mins = i.options.getInteger('minutes');
        if (!i.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) return i.reply({ content: 'You need Moderate Members permission.', ephemeral: true });
        await target.timeout(mins * 60000, `${reason} | Moderator: ${i.user.tag}`);
        action = 'timeout';
      }
      if (name === 'warn') {
        if (!i.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) return i.reply({ content: 'You need Moderate Members permission.', ephemeral: true });
        await addWarning({ guildId: i.guildId, userId: user.id, moderatorId: i.user.id, reason });
      }
      const c = await createCase({ guildId: i.guildId, targetId: user.id, moderatorId: i.user.id, action, reason, durationSeconds: name === 'timeout' ? i.options.getInteger('minutes') * 60 : null });
      return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle(`✅ ${name.toUpperCase()} recorded`).setDescription(`Target: ${user}\nReason: ${reason}\nCase: **#${c.id}**`).setFooter({ text: 'NEXUS Moderation' })], ephemeral: true });
    }
    if (name === 'unban') { if(!i.memberPermissions.has(PermissionFlagsBits.BanMembers))return i.reply({content:'You need Ban Members permission.',ephemeral:true});const id=i.options.getString('user_id');if(!/^\d{17,20}$/.test(id))return i.reply({content:'Provide a valid Discord user ID.',ephemeral:true});await i.guild.members.unban(id,safe(i.options.getString('reason')));const c=await createCase({guildId:i.guildId,targetId:id,moderatorId:i.user.id,action:'unban',reason:safe(i.options.getString('reason'))});return i.reply({content:`🔓 Unbanned <@${id}>. Case #${c.id}.`,ephemeral:true}); }
    if (name === 'purge') { if(!hasPermission(i,PermissionFlagsBits.ManageMessages))return i.reply({content:'You need Manage Messages permission.',ephemeral:true});const amount=i.options.getInteger('amount');const deleted=await i.channel.bulkDelete(amount,true);return i.reply({content:`🧹 Deleted ${deleted.size} recent messages. Messages older than 14 days cannot be bulk deleted.`,ephemeral:true}); }
    if (name === 'slowmode') { if(!hasPermission(i,PermissionFlagsBits.ManageChannels))return i.reply({content:'You need Manage Channels permission.',ephemeral:true});const seconds=i.options.getInteger('seconds');await i.channel.setRateLimitPerUser(seconds,`Changed by ${i.user.tag}`);return i.reply({content:`🐢 Slowmode set to ${seconds} second(s).`,ephemeral:true}); }
    if (name === 'warnings') {
      const user = i.options.getUser('user');
      const rows = await getWarnings(i.guildId, user.id);
      return i.reply({ content: rows.length ? rows.map(w => `**#${w.id}** <t:${Math.floor(new Date(w.created_at).getTime() / 1000)}:d> — ${w.reason} (by <@${w.moderator_id}>)`).join('\n') : `${user.username} has no warnings.`, ephemeral: true });
    }
    if (name === 'case') {
      const c = await getCase(i.options.getInteger('case_id'), i.guildId);
      return i.reply({ content: c ? `**Case #${c.id}** · ${c.action}\nTarget: <@${c.target_id}>\nModerator: <@${c.moderator_id}>\nReason: ${c.reason}` : 'Case not found in this server.', ephemeral: true });
    }
    if (name === 'rank') {
      const user = i.options.getUser('user') || i.user;
      const r = await getRank(i.guildId, user.id);
      return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle(`🏆 ${user.username}'s Nexus Rank`).setThumbnail(user.displayAvatarURL()).addFields(
        { name: 'Level', value: String(r.level), inline: true }, { name: 'XP', value: String(r.xp), inline: true },
        { name: 'Rank', value: `#${r.rank || '—'}`, inline: true }, { name: 'Next level', value: String(Math.max(0, xpForLevel(r.level + 1) - r.xp)) })] });
    }
    if (name === 'leaderboard') {
      const rows = await leaderboard(i.guildId);
      return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🥇 NEXUS XP LEADERBOARD').setDescription(rows.length ? rows.map((r, n) => `**${n + 1}.** <@${r.user_id}> — Level ${r.level} · ${r.xp} XP`).join('\n') : 'No XP data yet.').setFooter({ text: 'NEXUS • Server Engagement' })] });
    }
    if (name === 'balance') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const u=i.options.getUser('user')||i.user; const a=await getAccount(i.guildId,u.id); return i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle(`💰 ${u.username}'s Nexus balance`).addFields({name:'Wallet',value:await formatCurrency(i.guildId,a.wallet),inline:true},{name:'Bank',value:await formatCurrency(i.guildId,a.bank),inline:true})],ephemeral:true}); }
    if (name === 'daily') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled. Ask a server manager to enable it in the Nexus dashboard.',ephemeral:true});const ec=(await getModuleConfig(i.guildId,'economy')).config;const a=await dailyReward(i.guildId,i.user.id,Number(ec.dailyReward||100)); return i.reply({content:`🎁 Daily reward claimed! Your wallet now has **${await formatCurrency(i.guildId,a.wallet)}**.` ,ephemeral:true}); }
    if (name === 'work') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const a=await playEarningGame(i.guildId,i.user.id,'work'); return i.reply({content:`🧰 ${a.message} You earned **${await formatCurrency(i.guildId,a.reward)}**. Wallet: **${await formatCurrency(i.guildId,a.wallet)}**.`,ephemeral:true}); }
    if (['crime','hunt','fish'].includes(name)) { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const a=await playEarningGame(i.guildId,i.user.id,name);return i.reply({content:`${name==='crime'?'🦹':name==='hunt'?'🏹':'🎣'} ${a.message} ${a.reward?`Reward: **${await formatCurrency(i.guildId,a.reward)}**.`:''} ${a.penalty?`Penalty: **${await formatCurrency(i.guildId,a.penalty)}**.`:''} Wallet: **${await formatCurrency(i.guildId,a.wallet)}**.`,ephemeral:true});}
    if (['slots','bet'].includes(name)) { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const wager=i.options.getInteger('wager');const result=name==='slots'?await playSlots(i.guildId,i.user.id,wager):await playBet(i.guildId,i.user.id,wager);const detail=name==='slots'?`Reels: ${result.reels.join(' | ')}`:`Roll: ${result.roll} (50% chance)`;return i.reply({content:`${name==='slots'?'🎰':'🎲'} ${detail}
${result.payout?`Payout: **${await formatCurrency(i.guildId,result.payout)}**`:'No payout this round.'}
Net: **${result.net>=0?'+':''}${await formatCurrency(i.guildId,Math.abs(result.net))}**
Wallet: **${await formatCurrency(i.guildId,result.wallet)}**`,ephemeral:true});}
    if (name === 'rob') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const target=i.options.getUser('user');if(target.bot)return i.reply({content:'Bots cannot be targeted.',ephemeral:true});const result=await robMember(i.guildId,i.user.id,target.id);return i.reply({content:result.success?`🥷 You stole **${await formatCurrency(i.guildId,result.amount)}** from ${target}.`:`🚨 You were caught and lost **${await formatCurrency(i.guildId,result.amount)}**.`,ephemeral:true});}
    if (name === 'deposit') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const a=await deposit(i.guildId,i.user.id,i.options.getInteger('amount')); return i.reply({content:`🏦 Deposit complete. Wallet: **${await formatCurrency(i.guildId,a.wallet)}** · Bank: **${await formatCurrency(i.guildId,a.bank)}**.`,ephemeral:true}); }
    if (name === 'withdraw') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const a=await withdraw(i.guildId,i.user.id,i.options.getInteger('amount')); return i.reply({content:`💳 Withdrawal complete. Wallet: **${await formatCurrency(i.guildId,a.wallet)}** · Bank: **${await formatCurrency(i.guildId,a.bank)}**.`,ephemeral:true}); }
    if (name === 'pay') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const u=i.options.getUser('user'); const a=await transfer(i.guildId,i.user.id,u.id,i.options.getInteger('amount')); return i.reply({content:`🤝 Transfer complete. Your wallet: **${await formatCurrency(i.guildId,a.from.wallet)}**.`,ephemeral:true}); }
    if (name === 'richest') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const rows=await economyLeaderboard(i.guildId);return i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 NEXUS ECONOMY LEADERBOARD').setDescription(rows.length?(await Promise.all(rows.map(async (r,n)=>`**${n+1}.** <@${r.user_id}> — ${await formatCurrency(i.guildId,r.total)}`))).join('\n'):'No balances yet.').setFooter({text:'NEXUS • Economy Engine'})]}); }
    if (name === 'inventory') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const rows=await listInventory(i.guildId,i.user.id);return i.reply({content:rows.length?rows.map(x=>`**${x.name}** × ${x.quantity} — #${x.id}`).join('\n'):'Your inventory is empty.',ephemeral:true}); }
    if (name === 'addcoins' || name === 'removecoins') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const u=i.options.getUser('user'),amount=i.options.getInteger('amount')*(name==='addcoins'?1:-1);const a=await adminAdjust(i.guildId,u.id,amount,i.user.id,`Admin command ${name}`);return i.reply({content:`💸 Updated <@${u.id}>. Wallet: **${await formatCurrency(i.guildId,a.wallet)}**.`,ephemeral:true}); }
    if (name === 'shop') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const items=await listShop(i.guildId); return i.reply({embeds:[new EmbedBuilder().setColor(0x8b5cf6).setTitle('🛍️ NEXUS SERVER SHOP').setDescription(items.length?(await Promise.all(items.map(async x=>`**#${x.id} · ${x.name}** — ${await formatCurrency(i.guildId,x.price)}\n${x.description||'No description'}${x.stock===null?'':` · Stock: ${x.stock}`}`))).join('\n\n'):'The shop is empty.').setFooter({text:'Use /buy item_id to purchase'})],ephemeral:true}); }
    if (name === 'buy') { if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Economy is disabled in this server.',ephemeral:true});const item=await buyItem(i.guildId,i.user.id,i.options.getInteger('item_id')); if(item.role_id){const role=await i.guild.roles.fetch(item.role_id).catch(()=>null);if(!await canAssignRole(i,role))return i.reply({content:'The purchased reward role is no longer assignable. Contact a server manager; your purchase was recorded.',ephemeral:true});const member=await i.guild.members.fetch(i.user.id);await member.roles.add(role,'Nexus shop purchase');} return i.reply({content:`🧾 Purchased **${item.name}** successfully.`,ephemeral:true}); }
    if (name === 'addshopitem') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'economy'))return i.reply({content:'Enable Economy before managing its shop.',ephemeral:true});const item=await addShopItem(i.guildId,{name:i.options.getString('name'),price:i.options.getInteger('price'),description:i.options.getString('description')||''}); return i.reply({content:`✅ Shop item **${item.name}** saved as #${item.id}.`,ephemeral:true}); }
    if (name === 'ticketpanel') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'tickets'))return i.reply({content:'Enable Tickets in the Nexus dashboard first.',ephemeral:true});const ch=i.options.getChannel('channel')||i.channel; await createTicketPanel(ch); return i.reply({content:`🎫 Ticket panel posted in ${ch}.`,ephemeral:true}); }
    if (name === 'giveaway') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'giveaways'))return i.reply({content:'Enable Giveaways in the Nexus dashboard first.',ephemeral:true});const gc=(await getModuleConfig(i.guildId,'giveaways')).config;const targetChannel=gc.defaultChannelId?await i.guild.channels.fetch(gc.defaultChannelId).catch(()=>null):i.channel;if(!targetChannel?.isTextBased())return i.reply({content:'The configured giveaway channel is not a text channel.',ephemeral:true});const id=await startGiveaway(targetChannel,{ prize:i.options.getString('prize'),durationMinutes:i.options.getInteger('minutes'),winnerCount:i.options.getInteger('winners')||1,createdBy:i.user.id}); return i.reply({content:`🎉 Giveaway #${id} started in this channel.`,ephemeral:true}); }
    if (name === 'backup') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'backups'))return i.reply({content:'Enable Backups in the Nexus dashboard first.',ephemeral:true});await i.deferReply({ephemeral:true});const b=await createBackup(i.guild,i.user.id);return i.editReply(`🧰 Structural backup **#${b.id}** saved (${b.bytes.toLocaleString()} bytes, SHA-256 ${b.checksum.slice(0,12)}…). Use \`/backup-list\` and \`/backup-restore\` to restore supported resources. Messages, webhooks, integrations and original IDs are not restorable.`); }
    if (name === 'backup-list') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});const rows=await listBackups(i.guildId);return i.reply({content:rows.length?rows.map(b=>`**#${b.id}** · <t:${Math.floor(new Date(b.created_at).getTime()/1000)}:R> · ${(Number(b.bytes)||0).toLocaleString()} bytes · by <@${b.created_by}>`).join('\n'):'No backups saved yet.',ephemeral:true});}
    if (name === 'backup-restore') { if(!hasPermission(i,PermissionFlagsBits.Administrator))return i.reply({content:'You need Administrator permission to restore server structure.',ephemeral:true});if(!await requireModule(i.guildId,'backups'))return i.reply({content:'Enable Backups in the Nexus dashboard first.',ephemeral:true});if(!i.options.getBoolean('confirm'))return i.reply({content:'Restore cancelled. Set confirm to true to proceed.',ephemeral:true});const backup=await getBackup(i.guildId,i.options.getInteger('backup_id'));if(!backup)return i.reply({content:'Backup not found in this server.',ephemeral:true});await i.deferReply({ephemeral:true});const result=await restoreBackup(i.guild,backup,i.user.id);return i.editReply(`♻️ Restore run **#${result.id}** finished with status **${result.status}**. Created ${result.report.roles.length} roles, ${result.report.channels.length} channels, ${result.report.emojis.length} emojis, ${result.report.stickers.length} stickers and restored ${result.report.bans.length} bans. Errors: ${result.report.errors.length}. Review the server carefully; IDs are regenerated and non-structural data is not restored.`); }
    if (name === 'temp-role') { if(!hasPermission(i,PermissionFlagsBits.ManageRoles))return i.reply({content:'You need Manage Roles permission.',ephemeral:true});if(!await requireModule(i.guildId,'autoroles'))return i.reply({content:'Enable the Roles module in the Nexus dashboard first.',ephemeral:true});const u=i.options.getUser('user'),role=i.options.getRole('role'),mins=i.options.getInteger('minutes'); const target=await i.guild.members.fetch(u.id); if(!await canAssignRole(i,role))return i.reply({content:'You or Nexus cannot manage that role due to role hierarchy.',ephemeral:true}); await addTemporaryRole(i.guildId,u.id,role.id,mins,i.user.id);try{await target.roles.add(role,'Nexus temporary role');}catch(e){await (await import('../../database/pool.js')).pool.query('DELETE FROM temp_roles WHERE guild_id=$1 AND user_id=$2 AND role_id=$3',[i.guildId,u.id,role.id]);throw e;} return i.reply({content:`⏱️ Added ${role} to ${u} for ${mins} minutes.`,ephemeral:true}); }
    if (name === 'birthday') { if(!await requireModule(i.guildId,'birthdays'))return i.reply({content:'Enable Birthdays in the Nexus dashboard first.',ephemeral:true});const month=i.options.getInteger('month'),day=i.options.getInteger('day');const max=new Date(Date.UTC(2024,month,0)).getUTCDate();if(day>max)return i.reply({content:`That month has only ${max} days.`,ephemeral:true});await (await import('../../database/pool.js')).pool.query('INSERT INTO birthdays(guild_id,user_id,month,day) VALUES($1,$2,$3,$4) ON CONFLICT(guild_id,user_id) DO UPDATE SET month=EXCLUDED.month,day=EXCLUDED.day,updated_at=now()',[i.guildId,i.user.id,month,day]);return i.reply({content:`🎂 Your birthday is saved as ${month}/${day}.`,ephemeral:true}); }
    if (name === 'reactionrole') { if(!hasPermission(i,PermissionFlagsBits.ManageRoles))return i.reply({content:'You need Manage Roles permission.',ephemeral:true});if(!await requireModule(i.guildId,'reactionroles'))return i.reply({content:'Enable Reaction Roles in the Nexus dashboard first.',ephemeral:true});const id=i.options.getString('message_id'),emoji=i.options.getString('emoji'),role=i.options.getRole('role');if(!await canAssignRole(i,role))return i.reply({content:'You or Nexus cannot manage that role due to role hierarchy.',ephemeral:true});const message=await i.channel.messages.fetch(id).catch(()=>null);if(!message)return i.reply({content:'Message not found in this channel.',ephemeral:true});const reaction=await message.react(emoji).catch(()=>null);if(!reaction)return i.reply({content:'Nexus could not add that emoji reaction.',ephemeral:true});await addReactionRole({guildId:i.guildId,channelId:i.channelId,messageId:id,emoji:reaction.emoji.id||reaction.emoji.name,roleId:role.id});return i.reply({content:`🎭 Reaction role linked: ${emoji} → ${role}.`,ephemeral:true}); }
    if (name === 'feedadd') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'socialfeeds'))return i.reply({content:'Enable Social Feeds in the Nexus dashboard first.',ephemeral:true});const platform=i.options.getString('platform'),creatorId=i.options.getString('creator_id'),feedCfg=(await getModuleConfig(i.guildId,'socialfeeds')).config,channel=i.options.getChannel('channel')||(feedCfg.defaultChannelId?await i.guild.channels.fetch(feedCfg.defaultChannelId).catch(()=>null):i.channel);if(!channel?.isTextBased())return i.reply({content:'Choose a valid text announcement channel.',ephemeral:true});await addFeedSubscription({guildId:i.guildId,platform,creatorId,channelId:channel.id});return i.reply({content:`📡 ${platform} feed subscription saved for ${channel}.`,ephemeral:true}); }
    if (name === 'verificationpanel') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'verification'))return i.reply({content:'Enable Verification in the Nexus dashboard first.',ephemeral:true});const ch=i.options.getChannel('channel')||i.channel;await postVerificationPanel(ch);return i.reply({content:`🛂 Verification panel posted in ${ch}. Configure the verified role in the dashboard first.`,ephemeral:true}); }
    if (name === 'customcommand') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'customcommands'))return i.reply({content:'Enable Custom Commands in the Nexus dashboard first.',ephemeral:true});const trigger=i.options.getString('trigger'),response=i.options.getString('response');await addCustomCommand(i.guildId,trigger,response,i.user.id);return i.reply({content:`🧩 Custom command \`${trigger}\` saved. Use it with the server prefix.`,ephemeral:true}); }
    if (name === 'deletecustomcommand') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'customcommands'))return i.reply({content:'Custom Commands are disabled.',ephemeral:true});await deleteCustomCommand(i.guildId,i.options.getString('trigger'));return i.reply({content:'🗑️ Custom command deleted if it existed.',ephemeral:true}); }
    if (name === 'addtag') { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});if(!await requireModule(i.guildId,'tags'))return i.reply({content:'Enable Tags in the Nexus dashboard first.',ephemeral:true});const t=await addTag(i.guildId,i.options.getString('name'),i.options.getString('content'),i.user.id); return i.reply({content:`🏷️ Tag **${t.name}** saved. Use \`/tag name:${t.name}\`.`,ephemeral:true}); }
    if (name === 'tag') { if(!await requireModule(i.guildId,'tags'))return i.reply({content:'Tags are disabled in this server.',ephemeral:true});const {rows}=await (await import('../../database/pool.js')).pool.query('SELECT content,allowed_role_id FROM tags WHERE guild_id=$1 AND name=$2',[i.guildId,i.options.getString('name').toLowerCase()]);const tag=rows[0];if(tag?.allowed_role_id){const member=await i.guild.members.fetch(i.user.id);if(!member.roles.cache.has(tag.allowed_role_id))return i.reply({content:'You do not have the role required to use this tag.',ephemeral:true});}const content=tag?parseVariables(tag.content,{user:i.user,guild:i.guild,channel:i.channel,client:i.client}):'Tag not found.';return i.reply({content,allowedMentions:{parse:[]}}); }
    if (['addxp', 'removexp', 'setlevel'].includes(name)) { if(!hasPermission(i,PermissionFlagsBits.ManageGuild))return i.reply({content:'You need Manage Server permission.',ephemeral:true});
      const user = i.options.getUser('user');
      const current = await getRank(i.guildId, user.id);
      const xp = name === 'setlevel' ? xpForLevel(i.options.getInteger('level')) : Math.max(0, Number(current.xp) + (name === 'addxp' ? 1 : -1) * i.options.getInteger('amount'));
      const r = await setXp(i.guildId, user.id, xp);
      return i.reply({ content: `✨ Updated <@${user.id}> — Level **${r.level}**, **${r.xp} XP**.`, ephemeral: true });
    }
  } catch (error) {
    console.error('[NEXUS] command error', error);
    const payload = { content: 'Nexus could not complete that action. Check permissions, role hierarchy, and bot logs.', ephemeral: true };
    if (i.deferred || i.replied) return i.followUp(payload);
    return i.reply(payload);
  }
}

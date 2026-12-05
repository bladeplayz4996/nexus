import { ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } from 'discord.js';
import { pool } from '../../database/pool.js';
import { getModuleConfig } from './config.js';

const ticketControls = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('nexus:ticket:claim').setLabel('Claim').setEmoji('🙋').setStyle(ButtonStyle.Primary),
  new ButtonBuilder().setCustomId('nexus:ticket:close').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger)
);
const reopenControl = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('nexus:ticket:reopen').setLabel('Reopen ticket').setEmoji('🔓').setStyle(ButtonStyle.Success)
);

export async function createTicketPanel(channel) {
  return channel.send({
    embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('✦ NEXUS SUPPORT')
      .setDescription('Need help? Open a private support ticket using the button below. Each member can have one open ticket at a time.')
      .setFooter({ text: 'NEXUS • Support Center' })],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('nexus:ticket:create').setLabel('Create a ticket').setStyle(ButtonStyle.Primary).setEmoji('🎫'))]
  });
}

export async function openTicket(interaction) {
  const cfg = await getModuleConfig(interaction.guildId, 'tickets');
  if (!cfg.enabled) return interaction.reply({ content: 'Tickets are currently disabled.', ephemeral: true });
  const maximum = Math.min(10, Math.max(1, Number(cfg.config.maxOpenTickets || 1)));
  const existing = (await pool.query("SELECT channel_id FROM tickets WHERE guild_id=$1 AND opener_id=$2 AND status='open' ORDER BY created_at DESC LIMIT $3", [interaction.guildId, interaction.user.id, maximum])).rows;
  if (existing.length >= maximum) return interaction.reply({ content: `You have reached the limit of ${maximum} open ticket(s): ${existing.map(row => `<#${row.channel_id}>`).join(', ')}`, ephemeral: true });
  const category = cfg.config.categoryId || null;
  const supportIds = (cfg.config.supportRoleIds || []).slice(0, 20);
  const overwrites = [
    { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
    ...supportIds.map(id => ({ id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages] }))
  ];
  const channel = await interaction.guild.channels.create({
    name: `ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 90) || `ticket-${interaction.user.id.slice(-5)}`,
    type: ChannelType.GuildText, parent: category, permissionOverwrites: overwrites, reason: `Nexus ticket opened by ${interaction.user.tag}`
  });
  let record;
  try {
    record = (await pool.query('INSERT INTO tickets(guild_id,channel_id,opener_id) VALUES($1,$2,$3) RETURNING id', [interaction.guildId, channel.id, interaction.user.id])).rows[0];
  } catch (error) {
    await channel.delete('Nexus ticket database record failed').catch(() => {});
    throw error;
  }
  const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle(`🎫 Ticket #${record.id}`)
    .setDescription(`Hello <@${interaction.user.id}>. Please describe your issue. A support member can claim this ticket.`)
    .addFields({ name: 'Opened by', value: `<@${interaction.user.id}>`, inline: true }, { name: 'Status', value: 'Open', inline: true })
    .setFooter({ text: 'NEXUS • Support Center' });
  await channel.send({ content: `<@${interaction.user.id}>`, embeds: [embed], components: [ticketControls()], allowedMentions: { users: [interaction.user.id] } });
  return interaction.reply({ content: `Your ticket has been created: ${channel}`, ephemeral: true });
}

async function getTicket(interaction) {
  return (await pool.query('SELECT * FROM tickets WHERE guild_id=$1 AND channel_id=$2 ORDER BY id DESC LIMIT 1', [interaction.guildId, interaction.channelId])).rows[0] || null;
}
async function isSupport(interaction, cfg) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return true;
  const ids = cfg.config.supportRoleIds || [];
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  return ids.some(id => member?.roles.cache.has(id));
}
async function saveTranscript(channel) {
  const collected = [];
  let before;
  while (collected.length < 1000) {
    const limit = Math.min(100, 1000 - collected.length);
    const batch = await channel.messages.fetch({ limit, ...(before ? { before } : {}) }).catch(() => null);
    if (!batch?.size) break;
    collected.push(...batch.values());
    before = batch.last()?.id;
    if (batch.size < limit || !before) break;
  }
  return collected.sort((a, b) => a.createdTimestamp - b.createdTimestamp).map(message => ({
    id: message.id, authorId: message.author?.id || null, authorTag: message.author?.tag || 'Unknown',
    content: message.content || '', createdAt: message.createdAt?.toISOString() || null,
    attachments: [...(message.attachments?.values() || [])].map(a => ({ name: a.name, url: a.url }))
  }));
}

export async function claimTicket(interaction) {
  const ticket = await getTicket(interaction);
  if (!ticket || ticket.status !== 'open') return interaction.reply({ content: 'This is not an open Nexus ticket.', ephemeral: true });
  const cfg = await getModuleConfig(interaction.guildId, 'tickets');
  if (!await isSupport(interaction, cfg)) return interaction.reply({ content: 'Only configured support staff can claim tickets.', ephemeral: true });
  if (ticket.claimed_by && ticket.claimed_by !== interaction.user.id) return interaction.reply({ content: `This ticket is already claimed by <@${ticket.claimed_by}>.`, ephemeral: true });
  await pool.query('UPDATE tickets SET claimed_by=$3,last_activity_at=now() WHERE guild_id=$1 AND channel_id=$2', [interaction.guildId, interaction.channelId, interaction.user.id]);
  await interaction.message.edit({ components: [ticketControls()] }).catch(() => {});
  return interaction.reply({ content: `🙋 Ticket claimed by ${interaction.user}.`, allowedMentions: { users: [interaction.user.id] } });
}

export async function closeTicket(interaction) {
  const ticket = await getTicket(interaction);
  if (!ticket || ticket.status !== 'open') return interaction.reply({ content: 'This channel is not an open Nexus ticket.', ephemeral: true });
  const cfg = await getModuleConfig(interaction.guildId, 'tickets');
  if (ticket.opener_id !== interaction.user.id && !await isSupport(interaction, cfg)) return interaction.reply({ content: 'Only the ticket opener or support staff can close this ticket.', ephemeral: true });
  const transcript = await saveTranscript(interaction.channel);
  await pool.query("UPDATE tickets SET status='closed',closed_at=now(),transcript=$3::jsonb,last_activity_at=now() WHERE guild_id=$1 AND channel_id=$2", [interaction.guildId, interaction.channelId, JSON.stringify(transcript)]);
  await interaction.channel.permissionOverwrites.edit(ticket.opener_id, { SendMessages: false }, 'Nexus ticket closed').catch(() => {});
  await interaction.channel.setName(`closed-${interaction.channel.name}`.slice(0, 100)).catch(() => {});
  const transcriptChannel = cfg.config.transcriptChannelId ? await interaction.guild.channels.fetch(cfg.config.transcriptChannelId).catch(() => null) : null;
  if (transcriptChannel?.isTextBased()) {
    const lines = transcript.map(m => `[${m.createdAt || ''}] ${m.authorTag} (${m.authorId || 'unknown'}): ${m.content}${m.attachments.length ? ` | ${m.attachments.map(a => a.url).join(', ')}` : ''}`);
    const transcriptText = lines.join('\n').slice(0, 7_500_000);
    const file = new AttachmentBuilder(Buffer.from(transcriptText, 'utf8'), { name: `nexus-ticket-${ticket.id}-transcript.txt` });
    await transcriptChannel.send({ content: `📄 Transcript for ticket #${ticket.id} · ${interaction.channel.name} · ${transcript.length} messages (maximum 1,000 captured)`, files: [file] }).catch(() => {});
  }
  await interaction.reply({ content: `🔒 Ticket #${ticket.id} closed by ${interaction.user}. The transcript is saved.`, components: [reopenControl()] });
}

export async function reopenTicket(interaction) {
  const ticket = await getTicket(interaction);
  if (!ticket || ticket.status !== 'closed') return interaction.reply({ content: 'This ticket is not closed.', ephemeral: true });
  const cfg = await getModuleConfig(interaction.guildId, 'tickets');
  if (ticket.opener_id !== interaction.user.id && !await isSupport(interaction, cfg)) return interaction.reply({ content: 'Only the ticket opener or support staff can reopen this ticket.', ephemeral: true });
  await pool.query("UPDATE tickets SET status='open',closed_at=NULL,reopened_at=now(),last_activity_at=now() WHERE guild_id=$1 AND channel_id=$2", [interaction.guildId, interaction.channelId]);
  await interaction.channel.permissionOverwrites.edit(ticket.opener_id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }, 'Nexus ticket reopened').catch(() => {});
  await interaction.channel.setName(interaction.channel.name.replace(/^closed-/, '').slice(0, 100)).catch(() => {});
  await interaction.reply({ content: `🔓 Ticket #${ticket.id} reopened.`, components: [ticketControls()] });
}

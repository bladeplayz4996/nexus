import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle
} from 'discord.js';
import { pool } from '../../database/pool.js';
import { getModuleConfig } from './config.js';

const digest = (id, answer) => createHash('sha256').update(`${id}:${String(answer).trim()}`).digest('hex');

export async function postVerificationPanel(channel) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nexus:verify').setLabel('Start verification').setEmoji('🛂').setStyle(ButtonStyle.Success)
  );
  return channel.send({
    embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('✦ NEXUS VERIFICATION')
      .setDescription('Complete a short arithmetic challenge to receive the verified member role.')
      .setFooter({ text: 'NEXUS • Server Verification' })],
    components: [row]
  });
}

export async function beginVerification(interaction) {
  const cfg = await getModuleConfig(interaction.guildId, 'verification');
  if (!cfg.enabled || !cfg.config.verifiedRoleId) return interaction.reply({ content: 'Verification is not configured for this server.', ephemeral: true });
  const role = await interaction.guild.roles.fetch(cfg.config.verifiedRoleId).catch(() => null);
  if (!role?.editable) return interaction.reply({ content: 'Nexus cannot assign the configured verified role. Check role hierarchy.', ephemeral: true });
  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (member.roles.cache.has(role.id)) return interaction.reply({ content: '✅ You are already verified.', ephemeral: true });
  const recent = await pool.query("SELECT count(*)::int AS count FROM verification_challenges WHERE guild_id=$1 AND user_id=$2 AND created_at>now()-interval '10 minutes'", [interaction.guildId, interaction.user.id]);
  if (recent.rows[0].count >= 5) return interaction.reply({ content: 'Too many verification attempts. Please wait a few minutes and try again.', ephemeral: true });
  const expiryMinutes = Math.min(15, Math.max(1, Number(cfg.config.captchaExpiryMinutes || 5)));
  const a = 11 + Math.floor(Math.random() * 39);
  const b = 7 + Math.floor(Math.random() * 32);
  const answer = a + b;
  const id = randomUUID().replaceAll('-', '').slice(0, 16);
  await pool.query(`INSERT INTO verification_challenges(id,guild_id,user_id,answer_hash,expires_at) VALUES($1,$2,$3,$4,now()+($5 * interval '1 minute'))`, [id, interaction.guildId, interaction.user.id, digest(id, answer), expiryMinutes]);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`nexus:verify:answer:${id}`).setLabel('Enter answer').setEmoji('✍️').setStyle(ButtonStyle.Primary)
  );
  return interaction.reply({ content: `🛂 **Verification challenge**\nWhat is **${a} + ${b}**? You have ${expiryMinutes} minute(s) and up to five attempts.`, components: [row], ephemeral: true });
}

export async function openVerificationModal(interaction, challengeId) {
  const { rows } = await pool.query('SELECT id FROM verification_challenges WHERE id=$1 AND guild_id=$2 AND user_id=$3 AND consumed_at IS NULL AND expires_at>now() AND attempts<5', [challengeId, interaction.guildId, interaction.user.id]);
  if (!rows[0]) return interaction.reply({ content: 'This verification challenge expired. Press Start verification to get a new one.', ephemeral: true });
  const modal = new ModalBuilder().setCustomId(`nexus:verify:submit:${challengeId}`).setTitle('Nexus verification');
  const answer = new TextInputBuilder().setCustomId('answer').setLabel('Enter the answer').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(3).setPlaceholder('Numbers only');
  modal.addComponents(new ActionRowBuilder().addComponents(answer));
  return interaction.showModal(modal);
}

export async function completeVerification(interaction, challengeId) {
  const answer = interaction.fields.getTextInputValue('answer').trim();
  const { rows } = await pool.query('SELECT answer_hash FROM verification_challenges WHERE id=$1 AND guild_id=$2 AND user_id=$3 AND consumed_at IS NULL AND expires_at>now() AND attempts<5', [challengeId, interaction.guildId, interaction.user.id]);
  if (!rows[0]) return interaction.reply({ content: 'This challenge is expired or already used. Start verification again.', ephemeral: true });
  const expected = Buffer.from(rows[0].answer_hash, 'hex');
  const supplied = Buffer.from(digest(challengeId, answer), 'hex');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    const result = await pool.query('UPDATE verification_challenges SET attempts=attempts+1 WHERE id=$1 AND consumed_at IS NULL RETURNING attempts', [challengeId]);
    const attempts = result.rows[0]?.attempts ?? 5;
    await interaction.reply({ content: attempts >= 5 ? '❌ Too many incorrect attempts. Start a new verification challenge.' : `❌ Incorrect answer. ${5 - attempts} attempt(s) remaining. Start a new challenge if needed.`, ephemeral: true });
    return;
  }
  const used = await pool.query('UPDATE verification_challenges SET consumed_at=now() WHERE id=$1 AND consumed_at IS NULL RETURNING id', [challengeId]);
  if (!used.rows.length) return interaction.reply({ content: 'This challenge was already used. Start verification again.', ephemeral: true });
  const cfg = await getModuleConfig(interaction.guildId, 'verification');
  const role = await interaction.guild.roles.fetch(cfg.config.verifiedRoleId).catch(() => null);
  if (!cfg.enabled || !role?.editable) return interaction.reply({ content: 'Verification role is unavailable. Please contact a server moderator.', ephemeral: true });
  const member = await interaction.guild.members.fetch(interaction.user.id);
  await member.roles.add(role, 'Nexus CAPTCHA-style arithmetic verification');
  return interaction.reply({ content: '✅ Verification complete. Welcome to the server!', ephemeral: true });
}

export async function expireVerificationChallenges() {
  await pool.query('DELETE FROM verification_challenges WHERE expires_at<now()-interval \'1 day\' OR consumed_at<now()-interval \'1 day\'');
}

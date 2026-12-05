import { ActionRowBuilder, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { pool } from '../../database/pool.js';

import { normalizeFormQuestions } from '../../shared/forms.js';
export { normalizeFormQuestions } from '../../shared/forms.js';

export async function showFormModal(interaction,formName) {
  const {rows}=await pool.query('SELECT id,name,description,questions FROM guild_forms WHERE guild_id=$1 AND lower(name)=lower($2) AND enabled=true',[interaction.guildId,formName]);
  const form=rows[0];
  if(!form)return interaction.reply({content:'That form does not exist or is disabled.',ephemeral:true});
  const questions=normalizeFormQuestions(form.questions);
  const modal=new ModalBuilder().setCustomId(`nexus:form:submit:${form.id}`).setTitle(form.name.slice(0,45));
  modal.addComponents(...questions.map(q=>new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId(q.id).setLabel(q.label).setStyle(q.type==='paragraph'?TextInputStyle.Paragraph:TextInputStyle.Short).setRequired(q.required).setMaxLength(1000)
  )));
  return interaction.showModal(modal);
}

export async function submitFormModal(interaction) {
  const formId=interaction.customId.split(':').at(-1);
  if(!/^\d+$/.test(formId))return interaction.reply({content:'Invalid form submission.',ephemeral:true});
  const {rows}=await pool.query('SELECT * FROM guild_forms WHERE guild_id=$1 AND id=$2 AND enabled=true',[interaction.guildId,formId]);
  const form=rows[0];
  if(!form)return interaction.reply({content:'This form is no longer available.',ephemeral:true});
  const questions=normalizeFormQuestions(form.questions);
  const answers=Object.fromEntries(questions.map(q=>[q.label,interaction.fields.getTextInputValue(q.id).slice(0,1000)]));
  const {rows:created}=await pool.query('INSERT INTO form_submissions(guild_id,form_id,user_id,answers) VALUES($1,$2,$3,$4::jsonb) RETURNING id,created_at',[interaction.guildId,form.id,interaction.user.id,JSON.stringify(answers)]);
  if(form.submission_channel_id){
    const channel=await interaction.guild.channels.fetch(form.submission_channel_id).catch(()=>null);
    if(channel?.isTextBased()){
      const embed=new EmbedBuilder().setColor(0x8b5cf6).setTitle(`📨 ${form.name} submission #${created[0].id}`).setDescription(`Submitted by ${interaction.user.tag} (${interaction.user.id})`).addFields(Object.entries(answers).slice(0,25).map(([name,value])=>({name:name.slice(0,256),value:String(value||'—').slice(0,1024)}))).setFooter({text:'NEXUS • Forms'}).setTimestamp();
      await channel.send({content:(form.review_role_ids||[]).map(id=>`<@&${id}>`).join(' ')||undefined,embeds:[embed],allowedMentions:{parse:[],roles:form.review_role_ids||[]}}).catch(()=>{});
    }
  }
  return interaction.reply({content:`✅ Your **${form.name}** application was saved as #${created[0].id}.`,ephemeral:true});
}

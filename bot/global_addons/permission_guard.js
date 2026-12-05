export function canManageGuild(member) { return Boolean(member?.permissions?.has('Administrator') || member?.permissions?.has('ManageGuild')); }
export async function canModerate(interaction,target) {
  if(target?.id===interaction.guild.ownerId)return 'The server owner cannot be moderated.';
  const actor=await interaction.guild.members.fetch(interaction.user.id).catch(()=>null);
  const bot=interaction.guild.members.me;
  if(!actor)return 'Could not verify your server membership.';
  if(target&&actor.id!==interaction.guild.ownerId&&target.roles.highest.position>=actor.roles.highest.position)return 'Your highest role must be above the target member.';
  if(target&&bot&&target.roles.highest.position>=bot.roles.highest.position)return 'Nexus role must be above the target member.';
  return null;
}

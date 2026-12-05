export const VARIABLE_REGISTRY = {
 'user.mention': c=>c.user?.toString?.() ?? (c.user?.id?`<@${c.user.id}>`:''),
 'user.username': c=>c.user?.username ?? '', 'user.tag': c=>c.user?.tag ?? c.user?.username ?? '', 'user.id': c=>c.user?.id ?? '',
 'user.avatar': c=>c.user?.displayAvatarURL?.() ?? '', 'user.nick': c=>c.member?.nickname ?? c.member?.displayName ?? '',
 'server.name': c=>c.guild?.name ?? '', 'server.id': c=>c.guild?.id ?? '', 'server.memberCount': c=>String(c.guild?.memberCount ?? ''), 'server.icon': c=>c.guild?.iconURL?.() ?? '',
 'channel.name': c=>c.channel?.name ?? '', 'channel.id': c=>c.channel?.id ?? '', 'channel.mention': c=>c.channel?.toString?.() ?? '',
 'bot.name': c=>c.client?.user?.username ?? 'Nexus', 'bot.mention': c=>c.client?.user?.id?`<@${c.client.user.id}>`:'',
 'command.name': c=>c.commandName ?? '', 'message.content': c=>c.message?.content ?? '', 'args': c=>c.args ?? '',
 'moderator.mention': c=>c.moderator?.toString?.() ?? '', 'moderator.tag': c=>c.moderator?.tag ?? '', 'target.mention': c=>c.target?.toString?.() ?? '',
 'level': c=>String(c.level ?? ''), 'xp': c=>String(c.xp ?? ''), 'rank': c=>String(c.rank ?? ''),
 'wallet': c=>String(c.wallet ?? ''), 'bank': c=>String(c.bank ?? ''), 'currency': c=>String(c.currency ?? 'coins'),
 'amount': c=>String(c.amount ?? ''), 'reason': c=>String(c.reason ?? ''), 'duration': c=>String(c.duration ?? ''),
 'case.id': c=>String(c.caseId ?? ''), 'warns.count': c=>String(c.warningCount ?? ''),
 'ticket.id': c=>String(c.ticketId ?? ''), 'ticket.number': c=>String(c.ticketId ?? ''), 'ticket.opener': c=>c.ticketOpener?.toString?.() ?? '',
 'prize': c=>String(c.prize ?? ''), 'winners': c=>String(c.winners ?? ''), 'ends_at': c=>String(c.endsAt ?? ''),
 'tag.name': c=>String(c.tagName ?? ''), 'event.title': c=>String(c.eventTitle ?? ''), 'event.time': c=>String(c.eventTime ?? ''),
 'stars': c=>String(c.stars ?? ''), 'message.link': c=>String(c.messageLink ?? ''), 'stat.value': c=>String(c.statValue ?? ''), 'member.count': c=>String(c.memberCount ?? c.guild?.memberCount ?? '')
};
export function parseVariables(input, context={}, allowed=Object.keys(VARIABLE_REGISTRY)) {
  return String(input ?? '').replace(/\{([a-zA-Z0-9_.]+)\}/g,(match,key)=>{
    if(!allowed.includes(key)||!VARIABLE_REGISTRY[key])return '';
    try{return String(VARIABLE_REGISTRY[key](context)??'')}catch{return '';}
  });
}
export const variableNames=Object.keys(VARIABLE_REGISTRY);
